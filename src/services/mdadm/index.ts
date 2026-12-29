// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import { getPackageManager } from 'packagemanager';
import type { Service } from '../types.js';

export const mdadm: Service = {
    id: "mdadm",
    name: "mdadm",
    description: () => cockpit.gettext("Software RAID monitoring"),
    async isInstalled() {
        const manager = await getPackageManager();
        return manager.is_installed(["mdadm"]);
    },
};
