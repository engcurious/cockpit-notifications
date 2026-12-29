// SPDX-License-Identifier: LGPL-2.1-or-later

import React from 'react';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';

import cockpit from 'cockpit';
import { useEvent, useObject } from 'hooks';
import * as service from 'service';

import type { Service, UnitStatus } from './services/types.js';

const _ = cockpit.gettext;

// The JavaScript helper infers only the initial null values for exists and state.
type ServiceProxy = cockpit.EventSource<{ changed(): void }> & {
    exists: boolean | null;
    state?: UnitStatus | null;
    unit?: { SubState: string };
};

function watchUnits(units: string[]) {
    const proxies = units.map(unit =>
        service.proxy(unit, unit.endsWith(".timer") ? "Timer" : "Service") as unknown as ServiceProxy);
    const group = cockpit.event_target({
        proxies,
        close() {
            for (const proxy of proxies)
                proxy.removeEventListener("changed", changed);
        },
    });
    const changed = () => group.dispatchEvent("changed");
    for (const proxy of proxies)
        proxy.addEventListener("changed", changed);
    return group;
}

function unitStatus(proxy: ServiceProxy, unit: string): UnitStatus {
    if (proxy.exists === null)
        return "loading";
    if (!proxy.exists)
        return "unavailable";
    if (unit.endsWith(".timer") && proxy.state === "running" && proxy.unit?.SubState === "waiting")
        return "scheduled";
    return proxy.state ?? "unknown";
}

export const ServiceStatus = (props: { service: Service }) => {
    const { units, combineStatus } = props.service;
    const group = useObject(() => watchUnits(units), watch => watch.close(), [units]);
    useEvent(group, "changed");

    const statuses = group.proxies.map((proxy, i) => unitStatus(proxy, units[i]));
    const status = combineStatus ? combineStatus(statuses) : statuses[0];
    switch (status) {
    case "loading":
        return <Spinner isInline aria-label={_("Loading service status")} />;
    case "unavailable":
        return _("Unavailable");
    case "scheduled":
        return _("Scheduled");
    case "running":
        return _("Running");
    case "stopped":
        return _("Stopped");
    case "starting":
        return _("Starting");
    case "stopping":
        return _("Stopping");
    case "failed":
        return _("Failed");
    default:
        return _("Unknown");
    }
};
