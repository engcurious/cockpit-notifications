// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';
import { watchNotifications } from './configuration.js';
import { AuditdSettings } from './settings.js';

export const auditd: Service = {
    id: "auditd",
    name: "auditd",
    description: () => cockpit.gettext("Audit log monitoring"),
    isInstalled: manager => manager.is_installed(["audit"]),
    units: ["auditd.service"],
    watchNotifications,
    settings: AuditdSettings,
};
