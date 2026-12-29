// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const smartd: Service = {
    id: "smartd",
    name: "smartd",
    description: () => cockpit.gettext("Disk health monitoring"),
    isInstalled: manager => manager.is_installed(["smartmontools"]),
    units: ["smartd.service"],
};
