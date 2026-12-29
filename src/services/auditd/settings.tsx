// SPDX-License-Identifier: LGPL-2.1-or-later

import React, { useEffect, useState } from 'react';
import { ActionList, ActionListItem } from '@patternfly/react-core/dist/esm/components/ActionList/index.js';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Form, FormGroup, FormHelperText } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { HelperText, HelperTextItem } from '@patternfly/react-core/dist/esm/components/HelperText/index.js';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';
import { Switch } from '@patternfly/react-core/dist/esm/components/Switch/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';

import cockpit from 'cockpit';
import { type ConfigurationResult, watchConfiguration } from './configuration.js';

const _ = cockpit.gettext;

function formatThreshold(value: string | undefined) {
    if (!value)
        return _("Unknown");
    return value.endsWith("%") ? value : cockpit.format(_("$0 MiB"), value);
}

const AuditdFields = () => {
    const [config, setConfig] = useState<ConfigurationResult>();
    useEffect(() => watchConfiguration(setConfig), []);

    if (!config)
        return <Spinner isInline aria-label={_("Loading notification settings")} />;
    if (typeof config === "string") {
        const errors = {
            missing: _("The auditd configuration file was not found."),
            denied: _("You do not have permission to read the auditd configuration."),
            error: _("Could not read the auditd configuration."),
        };
        return <Alert isInline variant="warning" variantLabel={_("Warning")} title={errors[config]} />;
    }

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
    const { action, emergencyAction } = config;
    const showSwitch = action === "email" || action === "syslog";

    return (
        <>
            <FormGroup
                label={showSwitch ? _("Email notifications") : _("Low disk space action")}
                fieldId="auditd-email-notifications" hasNoPaddingTop
            >
                {showSwitch && (
                    <Switch
                        id="auditd-email-notifications" aria-label={_("Email notifications")}
                        aria-describedby="auditd-email-help"
                        isChecked={action === "email"} isDisabled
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
                    id="auditd-action-mail-acct" value={config.recipient ?? _("Unknown")}
                    readOnlyVariant="default"
                    aria-describedby="auditd-recipient-help"
                />
                <FormHelperText>
                    <HelperText id="auditd-recipient-help">
                        <HelperTextItem>{_("Email address or local alias for audit alerts.")}</HelperTextItem>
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
