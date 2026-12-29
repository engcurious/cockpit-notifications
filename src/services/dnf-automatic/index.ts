// SPDX-License-Identifier: LGPL-2.1-or-later

import cockpit from 'cockpit';
import type { Service } from '../types.js';

export const dnfAutomatic: Service = {
    id: "dnf-automatic",
    name: "DNF Automatic",
    description: () => cockpit.gettext("Automatic updates"),
};
