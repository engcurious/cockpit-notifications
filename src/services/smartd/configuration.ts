// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { NotificationState } from '../types.js';

const mailers = ["/usr/libexec/smartmontools/smartdnotify", "/usr/bin/mail", "/bin/mail"];
const otherOptionsWithValue = [
    "-n", "-T", "-o", "-S", "-l", "-e", "-s", "-i", "-I", "-r", "-R", "-C", "-U", "-W", "-F", "-v", "-P", "-c",
];

interface Settings {
    recipients?: string;
    handler?: string;
    hasModifier?: boolean;
    ignored?: boolean;
}

export function parseNotifications(text: string): NotificationState {
    let defaults: Settings = {};
    let enabled = false;
    let disabled = false;

    // smartd strips comments before joining continued lines.
    const config = text.replace(/#.*/g, "").replace(/\\[ \t]*\r?\n(?!$)/g, " ");
    for (const line of config.split("\n")) {
        const [device, ...args] = line.trim().split(/\s+/);
        if (!device)
            continue;
        if (device !== "DEFAULT" && device !== "DEVICESCAN" && !/^\/dev\/.+/.test(device))
            return "unknown";

        // Each DEFAULT starts over. Later -m and -M exec directives replace inherited values.
        const settings: Settings = device === "DEFAULT" ? {} : { ...defaults };
        for (let i = 0; i < args.length; i++) {
            const option = args[i];
            if (option === "-H" && /^0x[\da-f]+$/i.test(args[i + 1]))
                i++;
            if (["-a", "-H", "-f", "-p", "-u", "-t"].includes(option))
                continue;

            const value = args[++i];
            if (!value || value.startsWith("-"))
                return "unknown";
            if (option === "-m") {
                settings.recipients = value;
            } else if (option === "-M") {
                settings.hasModifier = true;
                if (value === "exec") {
                    const handler = args[++i];
                    if (!handler || handler.startsWith("-"))
                        return "unknown";
                    settings.handler = handler;
                } else if (!["once", "daily", "diminishing", "always", "test"].includes(value)) {
                    return "unknown";
                }
            } else if (option === "-d") {
                if (value === "ignore")
                    settings.ignored = true;
            } else if (!otherOptionsWithValue.includes(option)) {
                return "unknown";
            }
        }

        if (device === "DEFAULT") {
            defaults = settings;
            continue;
        }
        if (!settings.ignored) {
            const { recipients, handler, hasModifier } = settings;
            if (!recipients) {
                if (hasModifier)
                    return "unknown";
                disabled = true;
            } else {
                // A custom script or plugin may use a different notification channel.
                if (recipients === "<nomailer>" || (handler && !mailers.includes(handler)))
                    return "unknown";
                if (!recipients.split(",").every(address => /^[\w.+%-]+(?:@[\w.-]+)?$/.test(address)))
                    return "unknown";
                enabled = true;
            }
        }
        if (device === "DEVICESCAN")
            break;
    }
    if (enabled)
        return disabled ? "partial" : "enabled";
    return disabled ? "disabled" : "unknown";
}

export function watchNotifications(update: (state: NotificationState) => void) {
    const file = cockpit.file("/etc/smartmontools/smartd.conf");
    const watch = file.watch((content, _tag, error) => {
        update(error || content === null ? "unknown" : parseNotifications(content));
    });
    return () => {
        watch.remove();
        file.close();
    };
}
