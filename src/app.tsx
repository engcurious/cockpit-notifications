/*
 * SPDX-License-Identifier: LGPL-2.1-or-later
 *
 * Copyright (C) 2017 Red Hat, Inc.
 */

import React from 'react';
import { Page, PageSection } from '@patternfly/react-core/dist/esm/components/Page/index.js';
import { Title } from '@patternfly/react-core/dist/esm/components/Title/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';

import { NotificationMethods } from './notification-methods/notification-methods.jsx';
import { NotificationSources } from './notification-sources/notification-sources.jsx';

const _ = cockpit.gettext;

export const Application = () => {
    return (
        <Page className='pf-m-no-sidebar'>
            <PageSection hasBodyWrapper={false}>
                <Title headingLevel="h1" size="3xl">{_("Notifications")}</Title>
            </PageSection>
            <PageSection hasBodyWrapper={false}>
                <Stack hasGutter>
                    <NotificationMethods />
                    <NotificationSources />
                </Stack>
            </PageSection>
        </Page>
    );
};
