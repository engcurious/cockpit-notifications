// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import { fsinfo } from 'cockpit/fsinfo';
import { superuser } from 'superuser';

import type { UnitStatus } from '../types.js';
import { path } from './configuration.js';

export type ReloadResult = "applied" | "stopped" | "failed" | "rejected" | "unconfirmed";

const privileged = { superuser: "require", err: "message" } as const;
const settleMs = 1500;
const searchTimeoutMs = 2000;

// auditd generates its own non-monotonic serial numbers. Use the host clock
// and the privileged session's audit login ID, never the browser's clock.
function confirmation(records: string, start: number, login: string): ReloadResult {
    const events = records.split("\n").filter(line => {
        const match = line.match(/^type=DAEMON_CONFIG msg=audit\((\d+)\.(\d{3}):\d+\): op=reconfigure /);
        if (!match)
            return false;
        const elapsed = Number(match[1] + match[2]) - start;
        return elapsed > 0 && elapsed <= settleMs + searchTimeoutMs;
    });
    if (events.length !== 1)
        return "unconfirmed";

    // ENRICHED logs append a group separator and human-readable fields.
    const event = events[0].split("\x1d")[0].trimEnd();
    if (!event.includes(` auid=${login} `) || !/ pid=[1-9]\d* /.test(event))
        return "unconfirmed";
    if (event.includes(" state=changed ") && event.endsWith(" res=success"))
        return "applied";
    if (event.includes(" state=no-change ") && event.endsWith(" res=failed"))
        return "rejected";
    return "unconfirmed";
}

export async function reloadAuditd(daemon: { state?: UnitStatus | null }, tag: string, current: () => boolean): Promise<ReloadResult> {
    if (daemon.state !== "running")
        return daemon.state === "stopped" ? "stopped" : "unconfirmed";

    const login = (await cockpit.spawn(["cat", "/proc/self/loginuid"], privileged).catch(() => "")).trim();
    const start = Number(await cockpit.spawn(["date", "+%s%3N"], privileged).catch(() => ""));
    const info = await fsinfo(path, ["type", "tag"], { superuser: "require", follow: false }).catch(() => null);
    if (info?.type !== "reg" || info.tag !== tag || !current() || !superuser.allowed)
        return "unconfirmed";
    if (daemon.state !== "running")
        return daemon.state === "stopped" ? "stopped" : "unconfirmed";

    try {
        await cockpit.spawn(["service", "auditd", "reload"], privileged);
    } catch {
        return "failed";
    }

    if (!Number.isSafeInteger(start) || start <= 0 || !/^\d+$/.test(login) || login === "4294967295")
        return "unconfirmed";

    // Allow asynchronous reconfiguration to finish, then make one bounded search.
    await new Promise(resolve => setTimeout(resolve, settleMs));
    const search = cockpit.spawn(["ausearch", "--input-logs", "-m", "DAEMON_CONFIG", "--start", "recent", "--raw"], privileged);
    const timeout = setTimeout(() => search.close("timeout"), searchTimeoutMs);
    try {
        const records = await search;
        return current() && daemon.state === "running" ? confirmation(records, start, login) : "unconfirmed";
    } catch {
        return "unconfirmed";
    } finally {
        clearTimeout(timeout);
    }
}
