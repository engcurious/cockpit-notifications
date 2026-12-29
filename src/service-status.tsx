// SPDX-License-Identifier: LGPL-2.1-or-later

import React from 'react';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';

import cockpit from 'cockpit';
import { useEvent, useObject } from 'hooks';
import * as service from 'service';

const _ = cockpit.gettext;

// The JavaScript helper infers only the initial null values for exists and state.
type ServiceProxy = cockpit.EventSource<{ changed(): void }> & {
    exists: boolean | null;
    state?: string | null;
    unit?: { SubState: string };
};

export const ServiceStatus = ({ unit }: { unit: string }) => {
    const timer = unit.endsWith(".timer");
    const proxy = useObject(() => service.proxy(unit, timer ? "Timer" : "Service"), null, [unit]) as unknown as ServiceProxy;
    useEvent(proxy, "changed");

    if (proxy.exists === null)
        return <Spinner isInline aria-label={_("Loading service status")} />;
    if (!proxy.exists)
        return _("Unavailable");

    switch (proxy.state) {
    case "running":
        return timer && proxy.unit?.SubState === "waiting" ? _("Scheduled") : _("Running");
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
