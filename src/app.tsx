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

const _ = cockpit.gettext;

export const Application = () => {
    const installed = [
        { name: "mdadm", description: _("Software RAID monitoring") },
        { name: "smartd", description: _("Disk health monitoring") },
        { name: "auditd", description: _("Audit log monitoring") },
    ];
    const notInstalled = [
        { name: "NUT", description: _("UPS monitoring") },
        { name: "crond", description: _("Scheduled jobs") },
        { name: "DNF Automatic", description: _("Automatic updates") },
        { name: "Keepalived", description: _("High availability") },
        { name: "logrotate", description: _("Log rotation") },
    ];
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
                            rows={installed.map(({ name, description }) => ({
                                props: { key: name },
                                columns: [name, description, "—", "—", {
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
                                    rows={notInstalled.map(({ name, description }) => ({
                                        props: { key: name },
                                        columns: [name, description],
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
