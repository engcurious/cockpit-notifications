// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { NotificationState } from '../types.js';

const actions = ["ignore", "syslog", "rotate", "email", "suspend", "single"] as const;
type Action = typeof actions[number] | "halt" | "exec";

function parseAction(value: string | undefined, emergency = false): Action | undefined {
    const action = value?.toLowerCase();
    if (emergency && action === "halt")
        return "halt";
    if (action && /^exec\s+\/\S+$/.test(action))
        return "exec";
    return actions.find(name => name === action);
}

function parseThreshold(value: string | undefined) {
    return value && /^(\d+|[1-9]\d?%)$/.test(value) ? value : undefined;
}

export function isValidRecipient(value: string, limit: number) {
    if (value.length < 2 || value.length > limit || value.startsWith("-"))
        return false;

    const [local, domain, ...extra] = value.split("@");
    if (extra.length || !/^[\w+-]+(?:\.[\w+-]+)*$/.test(local))
        return false;
    return domain === undefined || (domain.includes(".") && domain.split(".").every(label =>
        /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)));
}

export function parseConfiguration(text: string, tag: cockpit.FileTag | null = null) {
    const values = new Map<string, string>();
    let recipientLimit = 0;
    for (const line of text.split("\n")) {
        const match = line.trimEnd().match(/^\s*((?:admin_)?space_left(?:_action)?|action_mail_acct)\b(.*)$/i);
        if (!match)
            continue;

        const key = match[1].toLowerCase();
        const assignment = match[2].trim();
        const value = assignment.slice(1).trim();
        // auditd's 512-byte buffer includes the original spacing, newline and terminating NUL.
        if (key === "action_mail_acct")
            recipientLimit = 510 - (new TextEncoder().encode(line).length - value.length);
        // Keep ambiguous or malformed directives unknown without losing other fields.
        values.set(key, values.has(key) || !assignment.startsWith("=") ? "" : value);
    }

    const recipient = values.get("action_mail_acct");
    return {
        tag,
        recipientLimit,
        action: parseAction(values.get("space_left_action")),
        recipient: recipient && isValidRecipient(recipient, recipientLimit) ? recipient : undefined,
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
