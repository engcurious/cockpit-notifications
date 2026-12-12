/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Card, CardBody, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { DescriptionList } from '@patternfly/react-core/dist/esm/components/DescriptionList/index.js';

import cockpit from 'cockpit';

import { Email } from './email/email.jsx';

const _ = cockpit.gettext;

export const NotificationMethods = () => {
    return (
        <Card>
            <CardTitle component="h2">{_("Notification methods")}</CardTitle>
            <CardBody>
                <DescriptionList isHorizontal>
                    <Email />
                </DescriptionList>
            </CardBody>
        </Card>
    );
};
