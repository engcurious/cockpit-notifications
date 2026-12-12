/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useEffect, useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Card, CardBody, CardHeader, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { List, ListItem } from '@patternfly/react-core/dist/esm/components/List/index.js';

import cockpit from 'cockpit';
import { EmptyStatePanel } from 'cockpit-components-empty-state';

import { SmtpConfiguration } from './smtp-configuration.jsx';
import { discoverInstances } from './smtp-settings.js';

const _ = cockpit.gettext;
type InstanceList = Awaited<ReturnType<typeof discoverInstances>["result"]>;

function instanceLabel(instance: InstanceList["instances"][number], primary: string) {
    const label = instance.name === "-" ? instance.directory : instance.name;
    return instance.directory === primary ? cockpit.format(_("Primary instance ($0)"), label) : label;
}

export function PostfixPage({ directory }: { directory: string | undefined }) {
    const [list, setList] = useState<InstanceList | "error" | null>(null);

    useEffect(() => {
        let active = true;
        const request = discoverInstances();
        request.result.then(instances => {
            if (active)
                setList(instances);
        }, error => {
            if (active) {
                console.warn("Unable to discover Postfix instances:", error);
                setList("error");
            }
        });
        return () => {
            active = false;
            request.cancel();
        };
    }, []);

    if (list === null)
        return <div role="status"><EmptyStatePanel loading paragraph={_("Discovering Postfix instances…")} /></div>;
    if (list === "error")
        return <Alert variant="danger" isInline title={_("Unable to discover Postfix instances")} />;

    if (directory) {
        const instance = list.instances.find(instance => instance.directory === directory);
        if (!instance)
            return <Alert variant="warning" isInline title={_("This Postfix instance is not available")} />;
        return <SmtpConfiguration key={directory} directory={instance.directory} label={instanceLabel(instance, list.primary)} />;
    }

    return (
        <Card>
            <CardHeader actions={{ actions: <Button variant="secondary" isDisabled>{_("Create instance")}</Button> }}>
                <CardTitle component="h2">{_("Postfix instances")}</CardTitle>
            </CardHeader>
            <CardBody>
                <List aria-label={_("Postfix instances")} isPlain isBordered>
                    {list.instances.map(instance => (
                        <ListItem key={instance.directory}>
                            <a href={"#" + cockpit.location.encode(["email", "postfix", instance.directory])}>
                                {instanceLabel(instance, list.primary)}
                            </a>
                        </ListItem>
                    ))}
                </List>
            </CardBody>
        </Card>
    );
}
