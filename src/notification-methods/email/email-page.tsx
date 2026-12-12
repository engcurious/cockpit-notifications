/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Card, CardBody, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';

import cockpit from 'cockpit';

import { Postfix } from './postfix/postfix.jsx';

const _ = cockpit.gettext;

export const EmailPage = () => (
    <Card>
        <CardTitle component="h2">{_("Delivery providers")}</CardTitle>
        <CardBody>
            <Postfix />
        </CardBody>
    </Card>
);
