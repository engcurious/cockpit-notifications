// SPDX-License-Identifier: LGPL-2.1-or-later

import React, { useEffect, useState } from 'react';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';

import cockpit from 'cockpit';
import type { NotificationState, Service } from './services/types.js';

const _ = cockpit.gettext;

export const NotificationStatus = ({ service }: { service: Service }) => {
    const [status, setStatus] = useState<NotificationState>();
    useEffect(() => service.watchNotifications?.(setStatus), [service]);

    if (!service.watchNotifications)
        return "—";

    switch (status) {
    case undefined:
        return <Spinner isInline aria-label={_("Loading notification status")} />;
    case "enabled":
        return _("Enabled");
    case "disabled":
        return _("Disabled");
    case "partial":
        return _("Partial");
    case "unknown":
        return _("Unknown");
    }
};
