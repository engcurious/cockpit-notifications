// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const logrotate: Service = {
    id: "logrotate",
    name: "logrotate",
    description: () => cockpit.gettext("Log rotation"),
    isInstalled: manager => manager.is_installed(["logrotate"]),
    units: ["logrotate.timer"],
};
