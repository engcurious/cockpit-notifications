// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const keepalived: Service = {
    id: "keepalived",
    name: "Keepalived",
    description: () => cockpit.gettext("High availability"),
    isInstalled: manager => manager.is_installed(["keepalived"]),
    units: ["keepalived.service"],
};
