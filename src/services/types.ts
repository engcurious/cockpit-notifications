// SPDX-License-Identifier: LGPL-2.1-or-later

export interface Service {
    id: string;
    name: string;
    description: () => string;
    isInstalled?: () => Promise<boolean>;
}
