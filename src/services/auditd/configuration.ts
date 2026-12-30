// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import { fsinfo } from 'cockpit/fsinfo';
import { superuser } from 'superuser';
import type { NotificationState } from '../types.js';

export const path = "/etc/audit/auditd.conf";
// auditd 4.2.2 reserves two bytes in its 512-byte buffer for LF and NUL.
const maxLineBytes = 510;
const encoder = new TextEncoder();
const actions = ["ignore", "syslog", "rotate", "email", "suspend", "single"] as const;
type Action = typeof actions[number] | "halt" | "exec";

function parseAction(value: string | undefined, emergency = false): Action | undefined {
    const action = value?.toLowerCase();
    if (emergency && action === "halt")
        return "halt";
    if (action && /^exec +\/\S+$/.test(action))
        return "exec";
    return actions.find(name => name === action);
}

function parseThreshold(value: string | undefined) {
    return value && /^(\d+|[1-9]\d?%)$/.test(value) ? value : undefined;
}

export function validateRecipient(value: string, limit: number) {
    if (!value)
        return "empty";
    if (encoder.encode(value).length > limit)
        return "tooLong";
    if (value.length < 2 || value.startsWith("-"))
        return "invalid";

    const [local, domain, ...extra] = value.split("@");
    if (extra.length || !/^[\w+-]+(?:\.[\w+-]+)*$/.test(local))
        return "invalid";
    const domainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
    if (domain !== undefined && (!domain.includes(".") || !domain.split(".").every(label => domainLabel.test(label))))
        return "invalid";
    return "valid";
}

export function parseConfiguration(text: string, tag: cockpit.FileTag | null = null) {
    const values = new Map<string, string>();
    const positions = new Map<string, number>();
    let recipientLimit = 0;
    const lines = text.split("\n");
    for (const [index, line] of lines.entries()) {
        const match = line.match(/^\s*((?:admin_)?space_left(?:_action)?|action_mail_acct)\b/i);
        if (!match)
            continue;

        const bytes = encoder.encode(line).length;
        // Count malformed duplicates, but accept only complete lines with space-separated tokens.
        const key = match[1].toLowerCase();
        const value = index < lines.length - 1 && bytes <= maxLineBytes
            ? line.match(/^ *\w+ += +(.+?) *$/)?.[1] ?? ""
            : "";
        positions.set(key, index);
        if (key === "action_mail_acct")
            recipientLimit = maxLineBytes - bytes + encoder.encode(value).length;
        // Keep ambiguous or malformed directives unknown without losing other fields.
        values.set(key, values.has(key) ? "" : value);
    }

    const recipient = values.get("action_mail_acct");
    return {
        text,
        tag,
        actionLine: positions.get("space_left_action"),
        recipientLine: positions.get("action_mail_acct"),
        recipientLimit,
        action: parseAction(values.get("space_left_action")),
        recipient: recipient && validateRecipient(recipient, recipientLimit) === "valid" ? recipient : undefined,
        threshold: parseThreshold(values.get("space_left")),
        emergencyThreshold: parseThreshold(values.get("admin_space_left")),
        emergencyAction: parseAction(values.get("admin_space_left_action"), true),
    };
}

export type Configuration = ReturnType<typeof parseConfiguration>;
export type ConfigurationResult = Configuration | "missing" | "denied" | "error";
export type Draft = Pick<Configuration, "action" | "recipient"> & { original: Configuration };

export function validTag(tag: cockpit.FileTag | null): tag is string {
    return typeof tag === "string" && tag !== "-" && /^\S+$/.test(tag);
}

export function prepareConfiguration(text: string, { action, recipient }: Pick<Draft, "action" | "recipient">) {
    if (text.includes("\0"))
        return undefined;
    const original = parseConfiguration(text);
    const lines = text.split("\n");
    if (action !== original.action) {
        const enable = original.action === "syslog" && action === "email";
        const disable = original.action === "email" && action === "syslog";
        if (original.actionLine === undefined || !(enable || disable) || (enable && !recipient))
            return undefined;
        lines[original.actionLine] = lines[original.actionLine].replace(/\S+(?= *$)/, enable ? "EMAIL" : "SYSLOG");
        if (encoder.encode(lines[original.actionLine]).length > maxLineBytes)
            return undefined;
    }
    if (recipient !== original.recipient) {
        if (!original.recipient || original.recipientLine === undefined || !recipient ||
            validateRecipient(recipient, original.recipientLimit) !== "valid")
            return undefined;
        lines[original.recipientLine] = lines[original.recipientLine].replace(/\S+(?= *$)/, recipient);
    }
    return lines.join("\n");
}

// fsinfo lacks link counts and extended attributes. Inspect only the fixed target, without a shell.
const inspectAttributes = `
import os, stat, sys
path = sys.argv[1]
fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
st = os.fstat(fd)
if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1:
    sys.exit(1)
attrs = set(os.listxattr(fd))
if attrs - {"security.selinux"} or "system.posix_acl_default" in os.listxattr(os.path.dirname(path)):
    sys.exit(1)
if "security.selinux" in attrs or os.path.exists("/sys/fs/selinux/enforce"):
    print(os.getxattr(fd, "security.selinux").hex())
else:
    print("none")
`;

async function metadata() {
    const { type, uid, gid, mode, tag } = await fsinfo(path, ["type", "uid", "gid", "mode", "tag"],
                                                       { superuser: "require", follow: false });
    if (type !== "reg" || uid == null || gid == null || mode == null || !tag)
        throw new Error();
    const context = await cockpit.spawn(["/usr/bin/python3", "-IB", "-c", inspectAttributes, path],
                                        { superuser: "require", err: "ignore" }).catch(() => "");
    if (!/^(none|[a-f0-9]+)\n$/.test(context))
        throw new Error();
    return { uid, gid, mode, tag, context };
}

function matches(bytes: Uint8Array | null, text: string) {
    const expected = encoder.encode(text);
    return bytes?.length === expected.length && bytes.every((byte, i) => byte === expected[i]);
}

export type SaveError = "invalid" | "denied" | "missing" | "unsafe" | "conflict" | "failed" | "unverified";

export async function saveConfiguration(draft: Draft): Promise<(Configuration & { tag: string }) | SaveError> {
    if (!superuser.allowed)
        return "denied";
    const { text, tag } = draft.original;
    const updated = prepareConfiguration(text, draft);
    if (!validTag(tag) || !updated || updated === text)
        return "invalid";

    // Binary reads detect bytes that Cockpit's text channel could have discarded.
    let file: cockpit.FileHandle<Uint8Array> | undefined;
    let stage: "inspect" | "replace" | "verify" = "inspect";
    try {
        file = cockpit.file(path, { binary: true, superuser: "require" });
        const before = await metadata();
        if (before.tag !== tag)
            return "conflict";
        const bytes = await file.read();
        if (bytes === null)
            return "missing";
        if (!matches(bytes, text))
            return "unsafe";

        stage = "replace";
        const newTag = await file.replace(encoder.encode(updated), tag);
        stage = "verify";
        const after = await metadata();
        if (!validTag(newTag) || newTag === tag || after.tag !== newTag ||
            before.uid !== after.uid || before.gid !== after.gid || before.mode !== after.mode ||
            before.context !== after.context || !matches(await file.read(), updated))
            return "unverified";
        return { ...parseConfiguration(updated), tag: newTag };
    } catch (error) {
        if (stage === "verify")
            return "unverified";
        const problem = (error as cockpit.BasicError)?.problem;
        if (problem === "change-conflict")
            return "conflict";
        if (problem === "access-denied")
            return "denied";
        if (problem === "not-found")
            return "missing";
        if (stage === "inspect")
            return "unsafe";
        return problem === "internal-error" ? "failed" : "unverified";
    } finally {
        file?.close();
    }
}

export function watchConfiguration(update: (result: ConfigurationResult) => void) {
    const file = cockpit.file(path, { superuser: "try" });
    const watch = file.watch((content, tag, error) => {
        if (error?.problem === "access-denied")
            update("denied");
        else if (error?.problem === "not-found" || (!error && content === null))
            update("missing");
        else if (error || content === null)
            update("error");
        else
            update(parseConfiguration(content, tag));
    });
    return () => {
        watch.remove();
        file.close();
    };
}

export function watchNotifications(update: (state: NotificationState) => void) {
    return watchConfiguration(result => {
        if (typeof result === "string" || !result.action || !result.emergencyAction)
            return update("unknown");
        const { action, emergencyAction } = result;
        if (action === "email" || emergencyAction === "email")
            return update("enabled");
        update(action === "exec" || emergencyAction === "exec" ? "unknown" : "disabled");
    });
}
