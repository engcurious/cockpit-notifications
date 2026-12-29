// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service, UnitStatus } from '../types.js';

const priority: UnitStatus[] = ["scheduled", "loading", "failed", "running", "starting", "stopping", "unknown", "stopped"];

export const dnfAutomatic: Service = {
    id: "dnf-automatic",
    name: "DNF Automatic",
    description: () => cockpit.gettext("Automatic updates"),
    async isInstalled(manager) {
        return await manager.is_installed(["dnf-automatic"]) || manager.is_installed(["dnf5-plugin-automatic"]);
    },
    units: [
        "dnf-automatic.timer",
        "dnf-automatic-download.timer",
        "dnf-automatic-install.timer",
        "dnf-automatic-notifyonly.timer",
        "dnf5-automatic.timer",
    ],
    combineStatus(statuses) {
        return priority.find(status => statuses.includes(status)) ?? "unavailable";
    },
};
