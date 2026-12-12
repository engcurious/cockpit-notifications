/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useEffect, useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Checkbox } from '@patternfly/react-core/dist/esm/components/Checkbox/index.js';
import { Form, FormGroup } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { FormSelect, FormSelectOption } from '@patternfly/react-core/dist/esm/components/FormSelect/index.js';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@patternfly/react-core/dist/esm/components/Modal/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';

import cockpit from 'cockpit';

import { discoverInstances, readSmtpSettings } from './smtp-settings.js';

const _ = cockpit.gettext;
type Settings = Awaited<ReturnType<typeof readSmtpSettings>["result"]>;
type InstanceList = Awaited<ReturnType<typeof discoverInstances>["result"]>;

function SmtpFields({ directory }: { directory: string }) {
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
        return <div role="status">{_("Reading Postfix SMTP settings…")}</div>;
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
        <>
            {(destination === null || tls === null || authentication === null) &&
                <Alert variant="warning" isInline title={_("Some settings are not supported by this form")} />}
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
        </>
    );
}

export function PostfixSmtpDialog({ onCancel }: { onCancel: () => void }) {
    const [list, setList] = useState<InstanceList | "error" | null>(null);
    const [selection, setSelection] = useState<string>();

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

    const directory = selection ?? (list && list !== "error" ? list.primary : "");

    return (
        <Modal
            id="postfix-configuration-dialog"
            aria-labelledby="postfix-configuration-title"
            position="top"
            variant="medium"
            isOpen
            onClose={onCancel}
        >
            <ModalHeader
                title={_("Postfix configuration")}
                labelId="postfix-configuration-title"
                description={_("This form shows instance-wide SMTP settings, not per-service overrides. Saving and credential entry are not available yet.")}
            />
            <ModalBody>
                {list === null
                    ? <div role="status">{_("Discovering Postfix instances…")}</div>
                    : list === "error"
                        ? <Alert variant="danger" isInline title={_("Unable to discover Postfix instances")} />
                        : (
                            <Form isHorizontal onSubmit={event => event.preventDefault()}>
                                <Alert
                                    variant="warning"
                                    isInline
                                    title={_("Changing an existing Postfix instance may affect other applications that use it.")}
                                />
                                <FormGroup label={_("Postfix instance")} fieldId="postfix-instance">
                                    <Flex gap={{ default: 'gapSm' }}>
                                        <FlexItem grow={{ default: 'grow' }}>
                                            <FormSelect id="postfix-instance" value={directory} onChange={(_event, value) => setSelection(value)}>
                                                {list.instances.map(({ name, directory }) => {
                                                    const label = name === "-" ? directory : name;
                                                    return (
                                                        <FormSelectOption
                                                            key={directory}
                                                            value={directory}
                                                            label={directory === list.primary
                                                                ? cockpit.format(_("Primary instance ($0)"), label)
                                                                : label}
                                                        />
                                                    );
                                                })}
                                            </FormSelect>
                                        </FlexItem>
                                        <Button variant="secondary" isDisabled>{_("Create instance")}</Button>
                                    </Flex>
                                </FormGroup>
                                <SmtpFields key={directory} directory={directory} />
                            </Form>
                        )}
            </ModalBody>
            <ModalFooter>
                <Button variant="primary" isDisabled>{_("Save")}</Button>
                <Button variant="link" onClick={onCancel}>{_("Cancel")}</Button>
            </ModalFooter>
        </Modal>
    );
}
