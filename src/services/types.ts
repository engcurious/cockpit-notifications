// SPDX-License-Identifier: LGPL-2.1-or-later

import type { PackageManager } from '_internal/packagemanager-abstract';

export interface Service {
    id: string;
    name: string;
    description: () => string;
    isInstalled: (manager: PackageManager) => Promise<boolean>;
    units?: string[];
}
