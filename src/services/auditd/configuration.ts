// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { NotificationState } from '../types.js';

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
    let recipientLimit = 0;
    const lines = text.split("\n");
    lines.pop(); // auditd skips an unterminated final line.
    for (const line of lines) {
        const match = line.match(/^ *((?:admin_)?space_left(?:_action)?|action_mail_acct)\b(.*)$/i);
        if (!match)
            continue;

        const bytes = encoder.encode(line).length;
        if (bytes > maxLineBytes)
            continue;

        // audit_strsplit separates tokens with spaces. The equals sign is its own token.
        const key = match[1].toLowerCase();
        const value = match[2].match(/^ += +(.+?) *$/)?.[1] ?? "";
        if (key === "action_mail_acct")
            recipientLimit = maxLineBytes - bytes + encoder.encode(value).length;
        // Keep ambiguous or malformed directives unknown without losing other fields.
        values.set(key, values.has(key) ? "" : value);
    }

    const recipient = values.get("action_mail_acct");
    return {
        tag,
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

export function watchConfiguration(update: (result: ConfigurationResult) => void) {
    const file = cockpit.file("/etc/audit/auditd.conf", { superuser: "try" });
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
