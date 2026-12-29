// SPDX-License-Identifier: LGPL-2.1-or-later

import { mdadm } from './mdadm/index.js';
import { smartd } from './smartd/index.js';
import { auditd } from './auditd/index.js';
import { nut } from './nut/index.js';
import { crond } from './crond/index.js';
import { dnfAutomatic } from './dnf-automatic/index.js';
import { keepalived } from './keepalived/index.js';
import { logrotate } from './logrotate/index.js';

const definitions = [mdadm, smartd, auditd, nut, crond, dnfAutomatic, keepalived, logrotate];

// Temporary grouping for the sample layout.
const installed = new Set([mdadm, smartd, auditd]);

export const services = definitions.map(service => ({
    ...service,
    installed: installed.has(service),
}));
