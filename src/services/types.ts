// SPDX-License-Identifier: LGPL-2.1-or-later

import type { ComponentType } from 'react';
import type { PackageManager } from '_internal/packagemanager-abstract';

export type UnitStatus = "loading" | "unavailable" | "scheduled" | "running" | "stopped" | "starting" | "stopping" | "failed" | "unknown";
export type NotificationState = "enabled" | "disabled" | "partial" | "unknown";

export interface Service {
    id: string;
    name: string;
    description: () => string;
    isInstalled: (manager: PackageManager) => Promise<boolean>;
    units: string[];
    combineStatus?: (statuses: UnitStatus[]) => UnitStatus;
    watchNotifications?: (update: (state: NotificationState) => void) => () => void;
    settings?: ComponentType;
}
