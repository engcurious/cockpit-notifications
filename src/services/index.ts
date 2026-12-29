// SPDX-License-Identifier: LGPL-2.1-or-later

import { mdadm } from './mdadm/index.js';
import { smartd } from './smartd/index.js';
import { auditd } from './auditd/index.js';
import { nut } from './nut/index.js';
import { crond } from './crond/index.js';
import { dnfAutomatic } from './dnf-automatic/index.js';
import { keepalived } from './keepalived/index.js';
import { logrotate } from './logrotate/index.js';

export const services = [mdadm, smartd, auditd, nut, crond, dnfAutomatic, keepalived, logrotate];
