/*
 * SPDX-License-Identifier: LGPL-2.1-or-later
 *
 * Copyright (C) 2017 Red Hat, Inc.
 */

import React from 'react';
import { Card, CardTitle } from "@patternfly/react-core/dist/esm/components/Card/index.js";
import { Page, PageSection } from '@patternfly/react-core/dist/esm/components/Page/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

export const Application = () => (
    <Page className='pf-m-no-sidebar'>
        <PageSection>
            <Stack hasGutter>
                <Card>
                    <CardTitle>{ _("Service Settings") }</CardTitle>
                </Card>
                <Card>
                    <CardTitle>{ _("Notification Settings") }</CardTitle>
                </Card>
            </Stack>
        </PageSection>
    </Page>
);
