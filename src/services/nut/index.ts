// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const nut: Service = {
    id: "nut",
    name: "NUT",
    description: () => cockpit.gettext("UPS monitoring"),
    isInstalled: manager => manager.is_installed(["nut-client"]),
    units: ["nut-monitor.service"],
};
