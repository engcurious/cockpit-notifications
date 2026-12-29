// SPDX-License-Identifier: LGPL-2.1-or-later

import React, { useState } from 'react';
import { ActionList, ActionListItem } from '@patternfly/react-core/dist/esm/components/ActionList/index.js';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Form, FormGroup, FormHelperText } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { HelperText, HelperTextItem } from '@patternfly/react-core/dist/esm/components/HelperText/index.js';
import { Switch } from '@patternfly/react-core/dist/esm/components/Switch/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

export const AuditdSettings = () => {
    const [emailEnabled, setEmailEnabled] = useState(false);
    const [recipient, setRecipient] = useState("root");

    return (
        <Form isHorizontal isWidthLimited onSubmit={event => event.preventDefault()}>
            <Alert
                isInline isPlain variant="info" variantLabel={_("Information")}
                title={_("This preview uses example values. Changes cannot be saved.")}
            />
            <FormGroup label={_("Email notifications")} fieldId="auditd-email-notifications" hasNoPaddingTop>
                <Switch
                    id="auditd-email-notifications" aria-label={_("Email notifications")}
                    aria-describedby="auditd-email-help"
                    isChecked={emailEnabled} onChange={(_, checked) => setEmailEnabled(checked)}
                />
                <FormHelperText>
                    <HelperText id="auditd-email-help">
                        <HelperTextItem>{_("Send an email when the audit log partition runs low on disk space.")}</HelperTextItem>
                    </HelperText>
                </FormHelperText>
            </FormGroup>
            <FormGroup label={_("Email recipient")} fieldId="auditd-action-mail-acct">
                <TextInput
                    id="auditd-action-mail-acct" value={recipient}
                    onChange={(_, value) => setRecipient(value)}
                    aria-describedby="auditd-recipient-help"
                />
                <FormHelperText>
                    <HelperText id="auditd-recipient-help">
                        <HelperTextItem>{_("Email address or local alias for audit alerts.")}</HelperTextItem>
                    </HelperText>
                </FormHelperText>
            </FormGroup>
            <FormGroup label={_("Low disk space threshold")} fieldId="auditd-space-left" hasNoPaddingTop>
                <output id="auditd-space-left">{cockpit.format(_("$0 MiB"), 75)}</output>
            </FormGroup>
            <FormGroup label={_("Emergency threshold")} fieldId="auditd-admin-space-left" hasNoPaddingTop>
                <output id="auditd-admin-space-left">{cockpit.format(_("$0 MiB"), 50)}</output>
            </FormGroup>
            <FormGroup label={_("Emergency action")} fieldId="auditd-admin-space-left-action" hasNoPaddingTop>
                <output id="auditd-admin-space-left-action">{_("Suspend logging")}</output>
            </FormGroup>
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
