// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const dnfAutomatic: Service = {
    id: "dnf-automatic",
    name: "DNF Automatic",
    description: () => cockpit.gettext("Automatic updates"),
    async isInstalled(manager) {
        return await manager.is_installed(["dnf-automatic"]) || manager.is_installed(["dnf5-plugin-automatic"]);
    },
};
