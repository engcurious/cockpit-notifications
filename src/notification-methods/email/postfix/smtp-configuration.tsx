/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useEffect, useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Card, CardBody, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { Checkbox } from '@patternfly/react-core/dist/esm/components/Checkbox/index.js';
import { Form, FormGroup } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { FormSelect, FormSelectOption } from '@patternfly/react-core/dist/esm/components/FormSelect/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { EmptyStatePanel } from 'cockpit-components-empty-state';

import { readSmtpSettings } from './smtp-settings.js';

const _ = cockpit.gettext;
type Settings = Awaited<ReturnType<typeof readSmtpSettings>["result"]>;

export function SmtpConfiguration({ directory, label }: { directory: string; label: string }) {
    const [settings, setSettings] = useState<Settings | "error" | null>(null);
    const [selectedEncryption, setSelectedEncryption] = useState<string>();
    const [selectedVerification, setSelectedVerification] = useState<boolean>();

    useEffect(() => {
        let active = true;
        const request = readSmtpSettings(directory);
        request.result.then(values => {
            if (active)
                setSettings(values);
        }, error => {
            if (active) {
                console.warn("Unable to read Postfix SMTP settings:", error);
                setSettings("error");
            }
        });
        return () => {
            active = false;
            request.cancel();
        };
    }, [directory]);

    if (settings === null)
        return <div role="status"><EmptyStatePanel loading paragraph={_("Reading Postfix SMTP settings…")} /></div>;
    if (settings === "error")
        return <Alert variant="danger" isInline title={_("Unable to read Postfix SMTP settings")} />;

    const { destination, tls, authentication } = settings;
    const unsupported = _("Not represented in this form");
    const encryption = selectedEncryption ?? tls?.encryption ?? "unsupported";
    const requiresTls = encryption === "encrypt" || encryption === "implicit";
    const verification = tls === null ? null : requiresTls && (selectedVerification ?? (tls.verification !== null));
    let verificationDescription;
    if (tls === null)
        verificationDescription = unsupported;
    else if (!requiresTls)
        verificationDescription = _("Certificate verification requires mandatory encryption.");
    else if (verification && tls.verification === "verify")
        verificationDescription = _("Postfix verify policy (normally matches the server hostname).");
    else if (verification && tls.verification === "secure")
        verificationDescription = _("Postfix secure policy (normally matches the next-hop domain).");
    return (
        <Card>
            <CardTitle component="h2">{label}</CardTitle>
            <CardBody>
                <Stack hasGutter>
                    <p>{_("This form shows instance-wide SMTP settings, not per-service overrides. Saving and credential entry are not available yet.")}</p>
                    <Alert variant="warning" isInline title={_("Changing an existing Postfix instance may affect other applications that use it.")} />
                    {(destination === null || tls === null || authentication === null) &&
                        <Alert variant="warning" isInline title={_("Some settings are not supported by this form")} />}
                </Stack>
            </CardBody>
            <CardBody>
                <Form isHorizontal onSubmit={event => event.preventDefault()}>
                    <FormGroup label={_("SMTP relay host")} fieldId="postfix-smtp-server">
                        <TextInput
                    id="postfix-smtp-server"
                    defaultValue={destination?.server ?? ""}
                    placeholder={destination ? _("Not set") : unsupported}
                    isDisabled={!destination}
                        />
                    </FormGroup>
                    <FormGroup label={_("SMTP port")} fieldId="postfix-smtp-port">
                        <TextInput
                    id="postfix-smtp-port"
                    defaultValue={destination?.port ?? ""}
                    placeholder={destination ? _("Not set") : unsupported}
                    inputMode="numeric"
                    isDisabled={!destination}
                        />
                    </FormGroup>
                    <FormGroup label={_("Encryption")} fieldId="postfix-smtp-encryption">
                        <FormSelect
                    id="postfix-smtp-encryption"
                    value={encryption}
                    isDisabled={tls === null}
                    onChange={(_event, value) => setSelectedEncryption(value)}
                        >
                            {tls === null && <FormSelectOption value="unsupported" label={unsupported} />}
                            <FormSelectOption value="" label={_("Not set (Postfix default)")} />
                            <FormSelectOption value="none" label={_("None")} />
                            <FormSelectOption value="may" label={_("Opportunistic STARTTLS")} />
                            <FormSelectOption value="encrypt" label={_("Required STARTTLS")} />
                            <FormSelectOption value="implicit" label={_("Implicit TLS")} />
                        </FormSelect>
                    </FormGroup>
                    <Checkbox
                id="postfix-smtp-verify"
                label={_("Verify server certificate")}
                isChecked={verification}
                isDisabled={!requiresTls}
                description={verificationDescription}
                onChange={(_event, checked) => setSelectedVerification(checked)}
                    />
                    <Checkbox
                id="postfix-smtp-authentication"
                label={_("Use SMTP authentication")}
                {...(authentication === null
                    ? { isChecked: null, isDisabled: true, description: unsupported }
                    : { defaultChecked: authentication })}
                    />
                    <FormGroup label={_("Username")} fieldId="postfix-smtp-username">
                        <TextInput id="postfix-smtp-username" value="" isDisabled />
                    </FormGroup>
                    <FormGroup label={_("Password")} fieldId="postfix-smtp-password">
                        <TextInput id="postfix-smtp-password" type="password" value="" isDisabled />
                    </FormGroup>
                    <FormGroup><Button variant="primary" isDisabled>{_("Save")}</Button></FormGroup>
                </Form>
            </CardBody>
        </Card>
    );
}
