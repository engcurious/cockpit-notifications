// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const crond: Service = {
    id: "crond",
    name: "crond",
    description: () => cockpit.gettext("Scheduled jobs"),
    isInstalled: manager => manager.is_installed(["cronie"]),
    units: ["crond.service"],
};
