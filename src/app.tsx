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
import { getPackageManager, PackageManagerName } from 'packagemanager';

import { services } from './services/index.js';
import { ServiceStatus } from './service-status.js';

const _ = cockpit.gettext;

export const Application = () => {
    const [results, setResults] = useState<Partial<Record<string, boolean | "unknown">>>({});
    const [unavailable, setUnavailable] = useState(false);

    useInit(async () => {
        const manager = await getPackageManager(true).catch(error => {
            console.warn("PackageKit unavailable", error);
            return null;
        });
        // Cockpit can return a previously cached manager before checking the flag.
        if (manager?.name !== PackageManagerName.PACKAGEKIT) {
            setUnavailable(true);
            return;
        }

        const nextResults: typeof results = {};
        for (const service of services) {
            try {
                nextResults[service.id] = await service.isInstalled(manager);
            } catch (error) {
                console.warn("Failed to check installation of", service.id, error);
                nextResults[service.id] = "unknown";
            }
        }
        setResults(nextResults);
    });

    const loading = !unavailable && services.some(service => results[service.id] === undefined);
    const installed = services.filter(service => results[service.id] === true);
    const notInstalled = services.filter(service => results[service.id] === false);
    const unknown = services.filter(service => results[service.id] === "unknown");
    const serviceColumns = [{ title: _("Service"), header: true }, _("Description")];

    return (
        <Page className='pf-m-no-sidebar'>
            <PageSection>
                <Stack hasGutter>
                    <Card>
                        <CardTitle>{ _("Service Settings") }</CardTitle>
                        {loading && (
                            <CardBody role="status">
                                <Spinner isInline aria-hidden="true" /> {_("Checking installed services")}
                            </CardBody>
                        )}
                        {(unavailable || unknown.length > 0) && (
                            <CardBody>
                                <Alert
                                    isInline
                                    variant="warning"
                                    title={unavailable
                                        ? _("PackageKit is required to detect installed services")
                                        : cockpit.format(_("Installation status unknown for $0"), unknown.map(service => service.name).join(", "))}
                                />
                            </CardBody>
                        )}
                        {(installed.length > 0 || notInstalled.length > 0) && (
                            <ListingTable
                                aria-label={_("Installed services")}
                                emptyCaption={_("No installed services found")}
                                columns={[...serviceColumns, _("Service Status"), _("Notifications"),
                                    { title: "", props: { "aria-label": _("Actions") } }]}
                                rows={installed.map(({ id, name, description, units: [unit] = [] }) => ({
                                    props: { key: id },
                                    columns: [name, description(), unit ? <ServiceStatus unit={unit} /> : "—", "—", {
                                        title: <Button variant="link" isDisabled>{ _("Edit") }</Button>,
                                        props: { isActionCell: true },
                                    }],
                                }))}
                            />
                        )}
                        {notInstalled.length > 0 && (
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
                        )}
                    </Card>
                    <Card>
                        <CardTitle>{ _("Notification Settings") }</CardTitle>
                    </Card>
                </Stack>
            </PageSection>
        </Page>
    );
};
