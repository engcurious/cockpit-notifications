/*
 * SPDX-License-Identifier: LGPL-2.1-or-later
 *
 * Copyright (C) 2017 Red Hat, Inc.
 */

import React from 'react';
import { Card, CardTitle } from "@patternfly/react-core/dist/esm/components/Card/index.js";
import { Page, PageSection } from '@patternfly/react-core/dist/esm/components/Page/index.js';
import { Title } from '@patternfly/react-core/dist/esm/components/Title/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

export const Application = () => {
    return (
        <Page className='pf-m-no-sidebar'>
            <PageSection hasBodyWrapper={false}>
                <Title headingLevel="h1" size="3xl">{_("Notifications")}</Title>
            </PageSection>
            <PageSection hasBodyWrapper={false}>
                <Stack hasGutter>
                    <Card>
                        <CardTitle component="h2">{_("Notification methods")}</CardTitle>
                    </Card>
                    <Card>
                        <CardTitle component="h2">{_("Notification sources")}</CardTitle>
                    </Card>
                </Stack>
            </PageSection>
        </Page>
    );
};
