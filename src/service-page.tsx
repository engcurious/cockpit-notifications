// SPDX-License-Identifier: LGPL-2.1-or-later

import React, { useEffect, useRef } from 'react';
import { Breadcrumb, BreadcrumbItem } from '@patternfly/react-core/dist/esm/components/Breadcrumb/index.js';
import { Card, CardBody, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { Content } from '@patternfly/react-core/dist/esm/components/Content/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import type { Service } from './services/types.js';

const _ = cockpit.gettext;

export const ServicePage = ({ service }: { service: Service }) => {
    const Settings = service.settings;
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        heading.current?.focus();
    }, [service]);

    return (
        <Stack hasGutter>
            <Breadcrumb aria-label={_("Breadcrumb")}>
                <BreadcrumbItem to="#/">{ _("Notifications") }</BreadcrumbItem>
                <BreadcrumbItem isActive aria-current="page">{service.name}</BreadcrumbItem>
            </Breadcrumb>
            <Content>
                <h1 ref={heading} tabIndex={-1}>{service.name}</h1>
                <p>{service.description()}</p>
            </Content>
            <Card>
                <CardTitle>{ _("Notification Settings") }</CardTitle>
                {Settings && <CardBody><Settings /></CardBody>}
            </Card>
        </Stack>
    );
};
