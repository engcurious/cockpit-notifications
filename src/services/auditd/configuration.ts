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

export function parseConfiguration(text: string) {
    const values = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
        const match = line.match(/^\s*((?:admin_)?space_left(?:_action)?|action_mail_acct)\b(.*)$/i);
        if (!match)
            continue;

        const key = match[1].toLowerCase();
        const assignment = match[2].trim();
        // Keep ambiguous or malformed directives unknown without losing other fields.
        values.set(key, values.has(key) || !assignment.startsWith("=") ? "" : assignment.slice(1).trim());
    }

    const recipient = values.get("action_mail_acct");
    return {
        action: parseAction(values.get("space_left_action")),
        recipient: recipient && /^[\w.+-]+(?:@[\w.-]+)?$/.test(recipient) ? recipient : undefined,
        threshold: parseThreshold(values.get("space_left")),
        emergencyThreshold: parseThreshold(values.get("admin_space_left")),
        emergencyAction: parseAction(values.get("admin_space_left_action"), true),
    };
}

export type ConfigurationResult = ReturnType<typeof parseConfiguration> | "missing" | "denied" | "error";

export function watchConfiguration(update: (result: ConfigurationResult) => void) {
    const file = cockpit.file("/etc/audit/auditd.conf", { superuser: "try" });
    const watch = file.watch((content, _tag, error) => {
        if (error?.problem === "access-denied")
            update("denied");
        else if (error?.problem === "not-found" || (!error && content === null))
            update("missing");
        else if (error || content === null)
            update("error");
        else
            update(parseConfiguration(content));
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
