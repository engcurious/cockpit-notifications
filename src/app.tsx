/*
 * SPDX-License-Identifier: LGPL-2.1-or-later
 *
 * Copyright (C) 2017 Red Hat, Inc.
 */

import React from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { ExpandableSection } from '@patternfly/react-core/dist/esm/components/ExpandableSection/index.js';
import { Card, CardBody, CardTitle } from "@patternfly/react-core/dist/esm/components/Card/index.js";
import { Page, PageSection } from '@patternfly/react-core/dist/esm/components/Page/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { ListingTable } from 'cockpit-components-table';

import { services } from './services/index.js';

const _ = cockpit.gettext;

export const Application = () => {
    const installed = services.filter(service => service.installed);
    const notInstalled = services.filter(service => !service.installed);
    const serviceColumns = [{ title: _("Service"), header: true }, _("Description")];

    return (
        <Page className='pf-m-no-sidebar'>
            <PageSection>
                <Stack hasGutter>
                    <Card>
                        <CardTitle>{ _("Service Settings") }</CardTitle>
                        <ListingTable
                            aria-label={_("Installed services")}
                            columns={[...serviceColumns, _("Service Status"), _("Notifications"),
                                { title: "", props: { "aria-label": _("Actions") } }]}
                            rows={installed.map(({ id, name, description }) => ({
                                props: { key: id },
                                columns: [name, description(), "—", "—", {
                                    title: <Button variant="link" isDisabled>{ _("Edit") }</Button>,
                                    props: { isActionCell: true },
                                }],
                            }))}
                        />
                        <CardBody>
                            <ExpandableSection toggleText={cockpit.format(_("Not installed ($0)"), notInstalled.length)}>
                                <ListingTable
                                    aria-label={_("Not installed")}
                                    columns={serviceColumns}
                                    rows={notInstalled.map(({ id, name, description }) => ({
                                        props: { key: id },
                                        columns: [name, description()],
                                    }))}
                                />
                            </ExpandableSection>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardTitle>{ _("Notification Settings") }</CardTitle>
                    </Card>
                </Stack>
            </PageSection>
        </Page>
    );
};
