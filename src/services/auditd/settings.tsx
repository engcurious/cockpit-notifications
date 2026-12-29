// SPDX-License-Identifier: LGPL-2.1-or-later

import React, { useEffect, useState } from 'react';
import { ActionList, ActionListItem } from '@patternfly/react-core/dist/esm/components/ActionList/index.js';
import { Alert, AlertActionLink } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Form, FormGroup, FormHelperText } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { HelperText, HelperTextItem } from '@patternfly/react-core/dist/esm/components/HelperText/index.js';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';
import { Switch } from '@patternfly/react-core/dist/esm/components/Switch/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';

import cockpit from 'cockpit';
import { type Configuration, type ConfigurationResult, isValidRecipient, watchConfiguration } from './configuration.js';

const _ = cockpit.gettext;

function formatThreshold(value: string | undefined) {
    if (!value)
        return _("Unknown");
    return value.endsWith("%") ? value : cockpit.format(_("$0 MiB"), value);
}

type Draft = Pick<Configuration, "action" | "recipient"> & { original: Configuration };

const AuditdFields = () => {
    const [latest, setLatest] = useState<ConfigurationResult>();
    const [draft, setDraft] = useState<Draft>();
    useEffect(() => watchConfiguration(setLatest), []);

    if (!latest)
        return <Spinner isInline aria-label={_("Loading notification settings")} />;

    let warning;
    if (typeof latest === "string") {
        const errors = {
            missing: _("The auditd configuration file was not found."),
            denied: _("You do not have permission to read the auditd configuration."),
            error: _("Could not read the auditd configuration."),
        };
        warning = <Alert isInline variant="warning" variantLabel={_("Warning")} title={errors[latest]} />;
    } else if (draft && latest.tag !== draft.original.tag) {
        warning = (
            <Alert
                isInline isLiveRegion variant="warning" variantLabel={_("Warning")} title={_("Configuration changed")}
                actionLinks={<AlertActionLink onClick={() => setDraft(undefined)}>{_("Reload configuration")}</AlertActionLink>}
            >
                {_("The auditd configuration has changed externally. Reload the configuration to discard your unsaved changes.")}
            </Alert>
        );
    }

    const config = draft?.original ?? latest;
    if (typeof config === "string")
        return warning;

    const { action, recipient } = draft ?? config;
    const { emergencyAction, recipientLimit } = config;
    const edit = (action: Configuration["action"], recipient: string | undefined) => {
        setDraft(action === config.action && recipient === config.recipient ? undefined : { original: config, action, recipient });
    };
    let recipientError;
    if (recipient === "")
        recipientError = _("Enter an email address or local alias.");
    else if (recipient && recipient.length > recipientLimit)
        recipientError = cockpit.format(_("Use at most $0 characters for this recipient."), recipientLimit);
    else if (recipient && !isValidRecipient(recipient, recipientLimit))
        recipientError = _("Enter a valid email address or local alias.");

    const actions = {
        ignore: _("Ignore"),
        syslog: _("Write to syslog"),
        rotate: _("Rotate logs"),
        email: _("Send email"),
        exec: _("Execute script"),
        suspend: _("Suspend logging"),
        single: _("Single-user mode"),
        halt: _("Halt system"),
    };
    const showSwitch = action === "email" || action === "syslog";

    return (
        <>
            {warning}
            <FormGroup
                label={showSwitch ? _("Email notifications") : _("Low disk space action")}
                fieldId="auditd-email-notifications" hasNoPaddingTop
            >
                {showSwitch && (
                    <Switch
                        id="auditd-email-notifications" aria-label={_("Email notifications")}
                        aria-describedby="auditd-email-help"
                        isChecked={action === "email"}
                        onChange={(_event, checked) => edit(checked ? "email" : "syslog", recipient)}
                    />
                )}
                {!showSwitch && (
                    <output id="auditd-email-notifications">{action ? actions[action] : _("Unknown")}</output>
                )}
                <FormHelperText>
                    <HelperText id="auditd-email-help">
                        <HelperTextItem>
                            {showSwitch
                                ? _("This switch applies only to the low disk space threshold.")
                                : _("The low disk space action is controlled by auditd.")}
                        </HelperTextItem>
                    </HelperText>
                </FormHelperText>
            </FormGroup>
            <FormGroup label={_("Email recipient")} fieldId="auditd-action-mail-acct">
                <TextInput
                    id="auditd-action-mail-acct" value={recipient ?? _("Unknown")}
                    readOnly={recipient === undefined}
                    onChange={(_event, value) => edit(action, value)}
                    validated={recipientError ? "error" : "default"}
                    aria-describedby="auditd-recipient-help"
                />
                <FormHelperText>
                    <HelperText id="auditd-recipient-help" isLiveRegion>
                        <HelperTextItem variant={recipientError ? "error" : "default"} screenReaderText={_("Error")}>
                            {recipientError ?? _("Email address or local alias for audit alerts.")}
                        </HelperTextItem>
                        {emergencyAction === "email" && (
                            <HelperTextItem>{_("This recipient is also used for emergency disk space notifications.")}</HelperTextItem>
                        )}
                    </HelperText>
                </FormHelperText>
            </FormGroup>
            <FormGroup label={_("Low disk space threshold")} fieldId="auditd-space-left" hasNoPaddingTop>
                <output id="auditd-space-left">{formatThreshold(config.threshold)}</output>
            </FormGroup>
            <FormGroup label={_("Emergency threshold")} fieldId="auditd-admin-space-left" hasNoPaddingTop>
                <output id="auditd-admin-space-left">{formatThreshold(config.emergencyThreshold)}</output>
            </FormGroup>
            <FormGroup label={_("Emergency action")} fieldId="auditd-admin-space-left-action" hasNoPaddingTop>
                <output id="auditd-admin-space-left-action">{emergencyAction ? actions[emergencyAction] : _("Unknown")}</output>
            </FormGroup>
        </>
    );
};

export const AuditdSettings = () => {
    return (
        <Form isHorizontal isWidthLimited onSubmit={event => event.preventDefault()}>
            <AuditdFields />
            <FormGroup isActionGroup>
                <ActionList>
                    <ActionListItem>
                        <Button variant="primary" isDisabled>{_("Save changes")}</Button>
                    </ActionListItem>
                    <ActionListItem>
                        <Button variant="link" onClick={() => cockpit.location.go([])}>{_("Cancel")}</Button>
                    </ActionListItem>
                </ActionList>
            </FormGroup>
        </Form>
    );
};
