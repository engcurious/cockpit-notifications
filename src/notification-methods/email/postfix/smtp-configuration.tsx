/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Card, CardBody, CardTitle } from '@patternfly/react-core/dist/esm/components/Card/index.js';
import { Checkbox } from '@patternfly/react-core/dist/esm/components/Checkbox/index.js';
import { Form, FormGroup } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { FormSelect, FormSelectOption } from '@patternfly/react-core/dist/esm/components/FormSelect/index.js';
import { HelperText, HelperTextItem } from '@patternfly/react-core/dist/esm/components/HelperText/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { EmptyStatePanel } from 'cockpit-components-empty-state';

import { useAdministrativeAccess } from './postfix.jsx';
import { readSmtpAuthentication, type SmtpAuthentication } from './smtp-credentials.js';
import { getSmtpChanges, prepareSmtpEdit, readSmtpSettings, requiresTls, saveSmtpSettings, smtpPreflightMessage, type Encryption } from './smtp-settings.js';

const _ = cockpit.gettext;
type Settings = Awaited<ReturnType<typeof readSmtpSettings>["result"]>;
type Baseline = Awaited<ReturnType<typeof prepareSmtpEdit>>;
const encryptionOptions = [
    { value: "", label: _("Not set (Postfix default)") },
    { value: "none", label: _("None") },
    { value: "may", label: _("Opportunistic STARTTLS") },
    { value: "encrypt", label: _("Required STARTTLS") },
    { value: "implicit", label: _("Implicit TLS") },
] as const;

function authenticationDescription(allowed: boolean | null, status: SmtpAuthentication | "error" | undefined) {
    if (allowed === false)
        return _("Administrative access is required to check SMTP authentication.");
    if (status === undefined)
        return _("Checking SMTP authentication…");
    if (status === "error")
        return _("Unable to check SMTP authentication.");

    const descriptions = {
        unconfigured: _("SMTP authentication is not configured."),
        supported: _("Compatible SMTP authentication policy is configured without credentials."),
        external: _("The password map is managed outside this form."),
        unsupported: _("This SMTP authentication configuration is not supported by this form."),
    };
    const details = [descriptions[status.configuration]];
    if (status.sasl === "none")
        details.push(_("Postfix does not provide the supported Cyrus SASL client."));
    else if (status.mechanisms === "unavailable")
        details.push(_("Neither PLAIN nor LOGIN is available in Cyrus SASL."));
    else if (status.mechanisms === "unverified")
        details.push(_("Could not verify PLAIN or LOGIN support in Cyrus SASL."));
    else
        details.push(_("Cyrus SASL provides PLAIN or LOGIN."));
    details.push(status.backend === "none"
        ? _("No supported Postfix password map backend is available.")
        : cockpit.format(_("Preferred password map backend: $0."), status.backend));
    return details.join(" ");
}

export function SmtpConfiguration({ directory, label }: { directory: string; label: string }) {
    const administrativeAccess = useAdministrativeAccess();
    const [settings, setSettings] = useState<Settings | "error" | null>(null);
    const [authenticationStatus, setAuthenticationStatus] = useState<SmtpAuthentication | "error">();
    const [server, setServer] = useState("");
    const [port, setPort] = useState("");
    const [encryption, setEncryption] = useState<Encryption>("");
    const [verify, setVerify] = useState(false);
    const [baseline, setBaseline] = useState<Baseline | string>();
    const [revision, setRevision] = useState(0);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<{ variant: "success" | "danger"; title: string }>();
    const reload = useCallback(() => {
        setBaseline(undefined);
        setNotice(undefined);
        setRevision(value => value + 1);
    }, []);

    useEffect(() => {
        let active = true;
        const request = readSmtpSettings(directory);
        const authenticationRequest = administrativeAccess ? readSmtpAuthentication(directory) : undefined;
        setBaseline(undefined);
        setAuthenticationStatus(undefined);
        authenticationRequest?.result.then(status => {
            if (active)
                setAuthenticationStatus(status);
        }, () => {
            if (active)
                setAuthenticationStatus("error");
        });
        request.result.then(values => {
            if (!active)
                return;
            setSettings(values);
            setServer(values.destination?.server ?? "");
            setPort(values.destination?.port ?? "");
            setEncryption(values.tls?.encryption ?? "");
            setVerify(Boolean(values.tls?.verification));
            if (administrativeAccess)
                prepareSmtpEdit(directory, values).then(snapshot => {
                    if (active)
                        setBaseline(snapshot);
                }, error => {
                    if (active)
                        setBaseline(smtpPreflightMessage(error));
                });
        }, error => {
            if (active) {
                console.warn("Unable to read Postfix SMTP settings:", error);
                setSettings("error");
            }
        });
        return () => {
            active = false;
            request.cancel();
            authenticationRequest?.cancel();
        };
    }, [directory, administrativeAccess, revision]);

    if (settings === null)
        return <div role="status"><EmptyStatePanel loading paragraph={_("Reading Postfix SMTP settings…")} /></div>;
    if (settings === "error")
        return (
            <Alert
                variant="danger"
                isInline
                title={_("Unable to read Postfix SMTP settings")}
                actionLinks={<Button variant="link" isInline onClick={reload}>{_("Retry")}</Button>}
            />
        );

    const { destination, tls, authentication } = settings;
    const unsupported = _("Not represented in this form");
    const mandatory = requiresTls(encryption);
    const verification = tls === null ? null : verify;
    const trustIssue = typeof baseline === "object" ? baseline.trustIssue : undefined;
    const editable = administrativeAccess === true && !!baseline && typeof baseline !== "string" && !saving && notice?.variant !== "danger";
    const draft = editable ? getSmtpChanges(settings, server, port, encryption, verify) : undefined;
    const invalid = draft?.error;
    const canSave = !!draft?.changes?.length && (!verify || !trustIssue);
    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!canSave || !draft?.changes?.length || !baseline || typeof baseline === "string")
            return;
        setSaving(true);
        setNotice(undefined);
        const error = await saveSmtpSettings(directory, baseline, draft);
        setSaving(false);
        if (error) {
            setNotice({ variant: "danger", title: error });
        } else {
            reload();
            setNotice({
                variant: "success",
                title: _("SMTP settings saved to disk. If this instance is running, reload it separately to apply the change predictably."),
            });
        }
    }

    let verificationDescription;
    if (tls === null)
        verificationDescription = unsupported;
    else if (!mandatory)
        verificationDescription = _("Certificate verification requires mandatory encryption.");
    else if (trustIssue)
        verificationDescription = trustIssue;
    else if (verification && tls.verification === "verify")
        verificationDescription = _("Postfix verify policy (normally matches the server hostname).");
    else if (verification)
        verificationDescription = _("Postfix secure policy (normally matches the next-hop domain).");
    return (
        <Card>
            <CardTitle component="h2">{label}</CardTitle>
            <CardBody>
                <Stack hasGutter>
                    <p>{_("This form can save the instance-wide relay, encryption, and certificate verification settings.")}</p>
                    <Alert variant="warning" isInline title={_("Changing an existing Postfix instance may affect other applications that use it.")} />
                    {(destination === null || tls === null || authentication === null) &&
                        <Alert variant="warning" isInline title={_("Some settings are not supported by this form")} />}
                    {administrativeAccess === false &&
                        <Alert variant="info" isInline title={_("Administrative access is required to save Postfix settings.")} />}
                    {administrativeAccess === true && baseline === undefined &&
                        <span role="status">{_("Checking whether SMTP settings can be edited…")}</span>}
                    {administrativeAccess === true && typeof baseline === "string" &&
                        <Alert
variant="warning" isInline title={baseline}
                               actionLinks={<Button variant="link" isInline onClick={reload}>{_("Reload settings")}</Button>}
                        />}
                    {notice &&
                        <Alert
variant={notice.variant} isInline title={notice.title}
                               actionLinks={notice.variant === "danger"
                                   ? <Button variant="link" isInline onClick={reload}>{_("Reload settings")}</Button>
                                   : undefined}
                        />}
                </Stack>
            </CardBody>
            <CardBody>
                <Form isHorizontal onSubmit={event => submit(event)}>
                    <FormGroup label={_("SMTP relay host")} fieldId="postfix-smtp-server">
                        <TextInput
                    id="postfix-smtp-server"
                    value={server}
                    placeholder={destination ? _("Not set") : unsupported}
                    isDisabled={!editable}
                    aria-describedby={invalid ? "postfix-relay-error" : undefined}
                    onChange={(_event, value) => setServer(value)}
                        />
                        <HelperText>
                            <HelperTextItem>{_("Use brackets to connect directly to the relay instead of looking up MX records.")}</HelperTextItem>
                            {!verify && encryption !== "implicit" &&
                                <HelperTextItem>{_("Leave both fields empty to use normal Postfix routing.")}</HelperTextItem>}
                        </HelperText>
                    </FormGroup>
                    <FormGroup label={_("SMTP port")} fieldId="postfix-smtp-port">
                        <TextInput
                    id="postfix-smtp-port"
                    value={port}
                    placeholder={destination ? _("Not set") : unsupported}
                    inputMode="numeric"
                    isDisabled={!editable}
                    aria-describedby={invalid ? "postfix-relay-error" : undefined}
                    onChange={(_event, value) => setPort(value)}
                        />
                        {invalid && <HelperText id="postfix-relay-error"><HelperTextItem variant="error">{invalid}</HelperTextItem></HelperText>}
                    </FormGroup>
                    <FormGroup label={_("Encryption")} fieldId="postfix-smtp-encryption">
                        <FormSelect
                    id="postfix-smtp-encryption"
                    value={tls ? encryption : "unsupported"}
                    isDisabled={!editable}
                    aria-describedby={invalid ? "postfix-relay-error" : undefined}
                    onChange={(_event, value) => {
                        const option = encryptionOptions.find(option => option.value === value);
                        if (option)
                            setEncryption(option.value);
                    }}
                        >
                            {tls === null && <FormSelectOption value="unsupported" label={unsupported} />}
                            {encryptionOptions.filter(option => option.value || tls?.encryption === "").map(({ value, label }) => (
                                <FormSelectOption
                                    key={value}
                                    value={value}
                                    label={label}
                                    isDisabled={verification === true && value !== "encrypt" && value !== "implicit"}
                                />
                            ))}
                        </FormSelect>
                    </FormGroup>
                    <Checkbox
                id="postfix-smtp-verify"
                label={_("Verify server certificate")}
                isChecked={verification}
                isDisabled={!editable || !mandatory || (!verify && !!trustIssue)}
                description={verificationDescription}
                onChange={(_event, checked) => setVerify(checked)}
                    />
                    <Checkbox
                id="postfix-smtp-authentication"
                label={_("Use SMTP authentication")}
                isChecked={authentication}
                isDisabled
                description={authenticationDescription(administrativeAccess, authenticationStatus)}
                    />
                    <FormGroup label={_("Username")} fieldId="postfix-smtp-username">
                        <TextInput id="postfix-smtp-username" value="" isDisabled />
                    </FormGroup>
                    <FormGroup label={_("Password")} fieldId="postfix-smtp-password">
                        <TextInput id="postfix-smtp-password" type="password" value="" isDisabled />
                    </FormGroup>
                    <FormGroup><Button type="submit" variant="primary" isDisabled={!canSave} isLoading={saving}>{_("Save")}</Button></FormGroup>
                </Form>
            </CardBody>
        </Card>
    );
}
