/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Card, CardBody, CardHeader, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { List, ListItem } from '@patternfly/react-core/dist/esm/components/List/index.js';
import { Tooltip } from '@patternfly/react-core/dist/esm/components/Tooltip/index.js';

import cockpit from 'cockpit';
import { EmptyStatePanel } from 'cockpit-components-empty-state';
import { useDialogs, WithDialogs } from 'dialogs.jsx';

import { CreateInstanceDialog, CreationNotice } from './create-instance-dialog.jsx';
import { createInstance, discoverInstances, getPendingCreation, type CreationResult, type InstanceList } from './postfix-instances.js';
import { useAdministrativeAccess } from './postfix.jsx';
import { SmtpConfiguration } from './smtp-configuration.jsx';

const _ = cockpit.gettext;

function instanceLabel(instance: InstanceList["instances"][number], primary: string) {
    const label = instance.name === "-" ? instance.directory : instance.name;
    return instance.directory === primary ? cockpit.format(_("Primary instance ($0)"), label) : label;
}

function PostfixList({ list, busy, stale, outcome, startCreation, refresh }: {
    list: InstanceList;
    busy: boolean;
    stale: boolean;
    outcome: CreationResult["outcome"] | undefined;
    startCreation: (suffix: string, allowInitialization: boolean, primary: string) => Promise<CreationResult>;
    refresh: () => void;
}) {
    const dialogs = useDialogs();
    const administrativeAccess = useAdministrativeAccess();
    const restricted = administrativeAccess === false;
    const createButton = (
        <Button
            variant="secondary"
            aria-haspopup="dialog"
            isDisabled={administrativeAccess === null}
            isAriaDisabled={restricted || busy || stale}
            onClick={() => {
                if (administrativeAccess && !busy && !stale && !getPendingCreation() && !dialogs.isActive())
                    dialogs.show(<CreateInstanceDialog primary={list.primary} startCreation={startCreation} />);
            }}
        >
            {_("Create instance")}
        </Button>
    );
    return (
        <Card>
            <CardHeader
                actions={{
                    actions: restricted
                        ? <Tooltip content={_("Administrative access is required to create a Postfix instance")}>{createButton}</Tooltip>
                        : createButton
                }}
            >
                <CardTitle component="h2">{_("Postfix instances")}</CardTitle>
            </CardHeader>
            <CardBody>
                {!dialogs.isActive() && outcome && <CreationNotice outcome={outcome} />}
                {!dialogs.isActive() && busy && <span role="status">{_("Updating Postfix instances…")}</span>}
                {stale && <DiscoveryError refresh={refresh} />}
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

function DiscoveryError({ refresh }: { refresh: () => void }) {
    return (
        <Alert
            variant="danger"
            isInline
            title={_("Unable to discover Postfix instances")}
            actionLinks={<Button variant="link" isInline onClick={refresh}>{_("Retry discovery")}</Button>}
        />
    );
}

export function PostfixPage({ directory }: { directory: string | undefined }) {
    const [request, setRequest] = useState(() => ({ creation: getPendingCreation() }));
    const [view, setView] = useState<{
        request: typeof request;
        list: InstanceList | null;
        stale: boolean;
        outcome?: CreationResult["outcome"];
    }>();

    useEffect(() => {
        let active = true;
        if (request.creation) {
            request.creation.then(({ list, outcome }) => {
                if (active)
                    setView(previous => ({ request, list: list ?? previous?.list ?? null, stale: !list, outcome }));
            });
            return () => { active = false };
        }
        const discovery = discoverInstances();
        discovery.result.then(list => {
            if (active)
                setView({ request, list, stale: false });
        }, error => {
            if (active) {
                console.warn("Unable to discover Postfix instances:", error);
                setView(previous => ({ request, list: previous?.list ?? null, stale: true }));
            }
        });
        return () => {
            active = false;
            discovery.cancel();
        };
    }, [request]);

    const refresh = useCallback(() => {
        setRequest({ creation: getPendingCreation() });
    }, []);

    const busy = view?.request !== request;
    const list = view?.list;
    const startCreation = useCallback((suffix: string, consent: boolean, primary: string) => {
        const creation = createInstance(suffix, consent, primary);
        setRequest({ creation });
        return creation;
    }, []);
    if (!list) {
        if (busy)
            return <div role="status"><EmptyStatePanel loading paragraph={_("Discovering Postfix instances…")} /></div>;
        return (
            <>
                {view.outcome && <CreationNotice outcome={view.outcome} />}
                <DiscoveryError refresh={refresh} />
            </>
        );
    }
    if (directory) {
        const instance = list.instances.find(instance => instance.directory === directory);
        if (!instance)
            return <Alert variant="warning" isInline title={_("This Postfix instance is not available")} />;
        return <SmtpConfiguration key={directory} directory={instance.directory} label={instanceLabel(instance, list.primary)} />;
    }

    return (
        <WithDialogs>
            <PostfixList
                list={list}
                busy={busy}
                stale={view.stale}
                outcome={view.outcome}
                refresh={refresh}
                startCreation={startCreation}
            />
        </WithDialogs>
    );
}
