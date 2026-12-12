/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Card, CardBody, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';

import { AutomaticUpdates } from './automatic-updates/automatic-updates.jsx';
import { DiskHealth } from './disk-health/disk-health.jsx';
import { SoftwareRaid } from './software-raid/software-raid.jsx';

const _ = cockpit.gettext;

export const NotificationSources = () => {
    return (
        <Card>
            <CardTitle component="h2">{_("Notification sources")}</CardTitle>
            <CardBody>
                <Stack component="ul" role="list" hasGutter>
                    <SoftwareRaid />
                    <DiskHealth />
                    <AutomaticUpdates />
                </Stack>
            </CardBody>
        </Card>
    );
};
