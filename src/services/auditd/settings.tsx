// SPDX-License-Identifier: LGPL-2.1-or-later

import React, { useEffect, useRef, useState } from 'react';
import { ActionList, ActionListItem } from '@patternfly/react-core/dist/esm/components/ActionList/index.js';
import { Alert, AlertActionLink } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Form, FormGroup, FormHelperText } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { HelperText, HelperTextItem } from '@patternfly/react-core/dist/esm/components/HelperText/index.js';
import { Spinner } from '@patternfly/react-core/dist/esm/components/Spinner/index.js';
import { Switch } from '@patternfly/react-core/dist/esm/components/Switch/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';

import cockpit from 'cockpit';
import { useEvent } from 'hooks';
import * as service from 'service';
import { superuser } from 'superuser';
import {
    type Configuration, type ConfigurationResult, type Draft, type SaveError,
    prepareConfiguration, saveConfiguration, validateRecipient, validTag, watchConfiguration
} from './configuration.js';
import { type ReloadResult, reloadAuditd } from './reload.js';

const _ = cockpit.gettext;
// Cockpit's service proxies live for the lifetime of the page.
let daemon: ReturnType<typeof service.proxy>;

function formatThreshold(value: string | undefined) {
    if (!value)
        return _("Unknown");
    return value.endsWith("%") ? value : cockpit.format(_("$0 MiB"), value);
}

const AuditdFields = ({ config, draft, edit, saving }: {
    config: Configuration;
    draft: Draft | undefined;
    edit: (action: Configuration["action"], recipient: string | undefined) => void;
    saving: boolean;
}) => {
    const { action, recipient } = draft ?? config;
    const { emergencyAction, recipientLimit } = config;

    const validation = recipient === undefined ? undefined : validateRecipient(recipient, recipientLimit);
    const recipientError = validation && {
        valid: undefined,
        empty: _("Enter an email address or local alias."),
        tooLong: cockpit.format(_("Use at most $0 characters for this recipient."), recipientLimit),
        invalid: _("Enter a valid email address or local alias."),
    }[validation];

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
            <FormGroup
                label={showSwitch ? _("Email notifications") : _("Low disk space action")}
                fieldId="auditd-email-notifications" hasNoPaddingTop
            >
                {showSwitch && (
                    <Switch
                        id="auditd-email-notifications" aria-label={_("Email notifications")}
                        aria-describedby="auditd-email-help"
                        isChecked={action === "email"} isDisabled={saving}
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
                    readOnly={recipient === undefined || saving}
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
    daemon ??= service.proxy("auditd.service");
    useEvent(superuser, "changed");
    const [latest, setLatest] = useState<ConfigurationResult>();
    const watchedTag = useRef<string | null>(null);
    const [draft, setDraft] = useState<Draft>();
    const [result, setResult] = useState<SaveError | "saving" | { saved: string, reload: ReloadResult }>();
    const pending = useRef(false);
    const [reload, setReload] = useState(0);
    const allowed = superuser.allowed;
    useEffect(() => watchConfiguration(value => {
        watchedTag.current = typeof value === "object" ? value.tag : null;
        setLatest(value);
    }), [reload, allowed]);

    const saving = result === "saving";
    const config = draft?.original ?? latest;
    const conflict = result === "conflict" || (draft && typeof latest === "object" && latest.tag !== draft.original.tag);
    const invalid = draft && !prepareConfiguration(draft.original.text, draft);
    const canSave = allowed && !saving && !conflict && result !== "unverified" &&
        typeof latest === "object" && validTag(latest.tag) && draft && !invalid;

    const edit = (action: Configuration["action"], recipient: string | undefined) => {
        if (typeof config !== "object" || saving)
            return;
        if (result !== "unverified" && result !== "conflict")
            setResult(undefined);
        setDraft(action === config.action && recipient === config.recipient ? undefined : { original: config, action, recipient });
    };

    const save = async () => {
        if (!canSave || !draft || pending.current)
            return;
        pending.current = true;
        setResult("saving");
        const response = await saveConfiguration(draft);
        if (typeof response === "string") {
            setResult(response);
        } else {
            // The watcher may have already delivered our write, or a newer external change.
            if (watchedTag.current === draft.original.tag)
                watchedTag.current = response.tag;
            const outcome = await reloadAuditd(daemon, response.tag, () => watchedTag.current === response.tag);
            setLatest(current => typeof current === "object" && current.tag === draft.original.tag ? response : current);
            setDraft(undefined);
            setResult({ saved: response.tag, reload: outcome });
        }
        pending.current = false;
    };

    const reloadConfiguration = () => {
        setDraft(undefined);
        if (result === "conflict" || result === "unverified") {
            setLatest(undefined);
            setReload(n => n + 1);
        }
        setResult(undefined);
    };

    let alert;
    if (result === "unverified" || (conflict && !saving)) {
        const uncertain = result === "unverified";
        alert = (
            <Alert
                isInline isLiveRegion variant="warning" variantLabel={_("Warning")}
                title={uncertain ? _("Could not verify the saved configuration") : _("Configuration changed")}
                actionLinks={<AlertActionLink onClick={reloadConfiguration}>{_("Reload configuration")}</AlertActionLink>}
            >
                {uncertain
                    ? _("The file may already have changed. Reload the configuration and check its contents and permissions before trying again.")
                    : _("The auditd configuration has changed externally. Reload the configuration to discard your unsaved changes.")}
            </Alert>
        );
    } else if (typeof result === "object" && typeof latest === "object" && (result.saved === latest.tag || result.reload === "unconfirmed")) {
        const messages = {
            applied: _("Configuration saved and applied."),
            stopped: _("Configuration saved. Changes will take effect when auditd starts."),
            failed: _("Configuration saved, but auditd could not be reloaded."),
            rejected: _("Configuration saved, but auditd rejected the configuration."),
            unconfirmed: _("Configuration saved. The auditd reload could not be confirmed."),
        };
        const applied = result.reload === "applied";
        const stopped = result.reload === "stopped";
        alert = (
            <Alert
                isInline isLiveRegion variant={applied ? "success" : stopped ? "info" : "warning"}
                variantLabel={applied ? _("Success") : stopped ? _("Information") : _("Warning")}
                title={messages[result.reload]}
            />
        );
    } else if (!saving) {
        const errors = {
            missing: _("The auditd configuration file was not found."),
            denied: _("You do not have permission to read the auditd configuration."),
            error: _("Could not read the auditd configuration."),
            invalid: _("The selected auditd settings cannot be changed safely."),
            unsafe: _("Could not verify the auditd file type, contents, permissions or security attributes. No changes were made."),
            failed: _("Could not save the auditd configuration."),
        };
        const recipientInvalid = draft?.recipient !== undefined &&
            validateRecipient(draft.recipient, draft.original.recipientLimit) !== "valid";
        let message;
        if (typeof latest === "string")
            message = errors[latest];
        else if (allowed === false)
            message = _("Administrative access is required to save changes.");
        else if (result === "denied")
            message = _("You do not have permission to save the auditd configuration.");
        else if (typeof result === "string")
            message = errors[result];
        else if (draft && invalid && draft.action === "email" && draft.recipient === undefined)
            message = _("A valid email recipient is required to enable notifications.");
        else if (latest && (!validTag(latest.tag) || (invalid && !recipientInvalid)))
            message = errors.invalid;
        if (message)
            alert = <Alert isInline isLiveRegion variant="warning" variantLabel={_("Warning")} title={message} />;
    }

    return (
        <Form isHorizontal isWidthLimited onSubmit={event => event.preventDefault()}>
            {alert}
            {!latest && <Spinner isInline aria-label={_("Loading notification settings")} />}
            {typeof config === "object" && <AuditdFields config={config} draft={draft} edit={edit} saving={saving} />}
            <FormGroup isActionGroup>
                <ActionList>
                    <ActionListItem>
                        <Button type="button" variant="primary" isDisabled={!canSave} isLoading={saving} onClick={save}>
                            {_("Save changes")}
                        </Button>
                    </ActionListItem>
                    <ActionListItem>
                        <Button variant="link" onClick={() => cockpit.location.go([])}>{_("Cancel")}</Button>
                    </ActionListItem>
                </ActionList>
            </FormGroup>
        </Form>
    );
};
