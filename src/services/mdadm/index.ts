// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const mdadm: Service = {
    id: "mdadm",
    name: "mdadm",
    description: () => cockpit.gettext("Software RAID monitoring"),
    isInstalled: manager => manager.is_installed(["mdadm"]),
    units: ["mdmonitor.service"],
};
