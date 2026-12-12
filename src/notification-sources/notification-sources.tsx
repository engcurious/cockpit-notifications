/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Card, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

export const NotificationSources = () => {
    return (
        <Card>
            <CardTitle component="h2">{_("Notification sources")}</CardTitle>
        </Card>
    );
};
