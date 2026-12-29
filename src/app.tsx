/*
 * SPDX-License-Identifier: LGPL-2.1-or-later
 *
 * Copyright (C) 2017 Red Hat, Inc.
 */

import React, { useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { ExpandableSection } from '@patternfly/react-core/dist/esm/components/ExpandableSection/index.js';
import { Card, CardBody, CardTitle } from "@patternfly/react-core/dist/esm/components/Card/index.js";
import { Page, PageSection } from '@patternfly/react-core/dist/esm/components/Page/index.js';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { ListingTable } from 'cockpit-components-table';
import { useInit } from 'hooks';

import { services } from './services/index.js';

const _ = cockpit.gettext;

export const Application = () => {
    const [results, setResults] = useState<Partial<Record<string, boolean | "unknown">>>({});

    useInit(() => {
        services.forEach(async ({ id, isInstalled }) => {
            if (!isInstalled)
                return;

            try {
                const installed = await isInstalled();
                setResults(previous => ({ ...previous, [id]: installed }));
            } catch (error) {
                console.warn("Failed to check installation of", id, error);
                setResults(previous => ({ ...previous, [id]: "unknown" }));
            }
        });
    });

    const rows = services.map(service => ({
        ...service,
        installed: service.isInstalled ? results[service.id] : service.sampleInstalled,
    }));
    const installed = rows.filter(service => service.installed === true);
    const notInstalled = rows.filter(service => service.installed === false);
    const serviceColumns = [{ title: _("Service"), header: true }, _("Description")];

    return (
        <Page className='pf-m-no-sidebar'>
            <PageSection>
                <Stack hasGutter>
                    <Card>
                        <CardTitle>{ _("Service Settings") }</CardTitle>
                        {rows.filter(service => service.installed === undefined).map(({ id, name }) => (
                            <CardBody key={id} role="status">
                                <Spinner isInline aria-hidden="true" /> {cockpit.format(_("Checking whether $0 is installed"), name)}
                            </CardBody>
                        ))}
                        {rows.filter(service => service.installed === "unknown").map(({ id, name }) => (
                            <CardBody key={id}>
                                <Alert isInline variant="warning" title={cockpit.format(_("Installation status of $0 is unknown"), name)} />
                            </CardBody>
                        ))}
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
