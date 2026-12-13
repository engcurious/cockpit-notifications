/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Checkbox } from '@patternfly/react-core/dist/esm/components/Checkbox/index.js';
import { Form, FormGroup } from '@patternfly/react-core/dist/esm/components/Form/index.js';
import { InputGroup, InputGroupItem, InputGroupText } from '@patternfly/react-core/dist/esm/components/InputGroup/index.js';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@patternfly/react-core/dist/esm/components/Modal/index.js';
import { TextInput } from '@patternfly/react-core/dist/esm/components/TextInput/index.js';

import cockpit from 'cockpit';
import { FormHelper } from 'cockpit-components-form-helper';
import { ModalError } from 'cockpit-components-inline-notification.jsx';
import { useDialogs } from 'dialogs.jsx';

import { useAdministrativeAccess } from './postfix.jsx';
import { blockedReason, instancePrefix, readCreationReadiness, validateInstanceSuffix, type CreationResult } from './postfix-instances.js';

const _ = cockpit.gettext;
const nameId = "postfix-instance-name";

export function CreationNotice({ outcome }: { outcome: CreationResult["outcome"] }) {
    if (outcome.kind === "error")
        return <ModalError dialogError={outcome.title} dialogErrorDetail={outcome.detail} />;
    if (outcome.kind === "created") {
        return outcome.labelingError
            ? (
                <Alert isInline isLiveRegion variant="warning" title={_("Instance created; SELinux labeling could not be verified")}>
                    {outcome.labelingError}
                </Alert>
            )
            : <Alert isInline isLiveRegion variant="success" title={cockpit.format(_("Created $0"), outcome.name)} />;
    }
    return null;
}

export function CreateInstanceDialog({ primary, startCreation }: {
    primary: string;
    startCreation: (suffix: string, allowInitialization: boolean, primary: string) => Promise<CreationResult>;
}) {
    const dialogs = useDialogs();
    const administrativeAccess = useAdministrativeAccess();
    const [suffix, setSuffix] = useState("");
    const [consent, setConsent] = useState(false);
    const [readiness, setReadiness] = useState<Awaited<ReturnType<typeof readCreationReadiness>> | "loading" | "error">("loading");
    const [fieldError, setFieldError] = useState<string>();
    const [result, setResult] = useState<CreationResult>();
    const [busy, setBusy] = useState(false);
    const mounted = useRef(false);
    const submitting = useRef(false);

    useEffect(() => {
        mounted.current = true;
        readCreationReadiness(primary).then(state => {
            if (mounted.current)
                setReadiness(state);
        }, error => {
            if (mounted.current) {
                console.warn("Unable to read Postfix multi-instance settings:", error);
                setReadiness("error");
            }
        });
        return () => { mounted.current = false };
    }, [primary]);

    const ready = administrativeAccess && (readiness === "ready" || (readiness === "initialize" && consent));
    const finished = result && (!result.list || result.outcome.kind === "created" ||
        (result.outcome.kind === "error" && result.outcome.mayHaveChanged));

    const submit = useCallback(async (event: React.FormEvent) => {
        event.preventDefault();
        if (!ready || finished || submitting.current)
            return;
        const invalid = validateInstanceSuffix(suffix);
        if (invalid) {
            setFieldError(invalid);
            return;
        }
        submitting.current = true;
        setBusy(true);
        setResult(undefined);
        const completion = await startCreation(suffix, consent, primary);
        if (!mounted.current)
            return;
        submitting.current = false;
        setBusy(false);
        setResult(completion);
        if (completion.outcome.kind === "conflict")
            setFieldError(completion.outcome.message);
        else if (completion.outcome.kind === "consent") {
            setReadiness("initialize");
            setConsent(false);
        } else if (completion.outcome.kind === "created" && !completion.outcome.labelingError)
            dialogs.close();
    }, [ready, finished, suffix, startCreation, consent, primary, dialogs]);

    const close = useCallback(() => {
        if (!submitting.current)
            dialogs.close();
    }, [dialogs]);

    return (
        <Modal
            isOpen
            position="top"
            variant="small"
            elementToFocus={`#${nameId}`}
            aria-labelledby="create-postfix-instance-title"
            {...(!busy && { onClose: close })}
        >
            <ModalHeader title={_("Create Postfix instance")} labelId="create-postfix-instance-title" />
            <ModalBody>
                <Form id="create-postfix-instance" onSubmit={submit}>
                    {result && <CreationNotice outcome={result.outcome} />}
                    {result && !result.list && <ModalError dialogError={_("Unable to refresh Postfix instances")} />}
                    {administrativeAccess === false && <ModalError dialogError={_("Administrative access is required to create a Postfix instance")} />}
                    {readiness === "loading" && <span role="status">{_("Checking multi-instance settings…")}</span>}
                    {readiness === "error" && <ModalError dialogError={_("Unable to read Postfix multi-instance settings")} />}
                    {readiness === "blocked" && <Alert isInline variant="warning" title={blockedReason()} />}
                    <FormGroup label={_("Instance name")} fieldId={nameId} isRequired>
                        <InputGroup>
                            <InputGroupText>{instancePrefix}</InputGroupText>
                            <InputGroupItem isFill>
                                <TextInput
                                    id={nameId}
                                    value={suffix}
                                    onChange={(_, value) => {
                                        setSuffix(value);
                                        setFieldError(undefined);
                                    }}
                                    aria-describedby={`${nameId}-helper`}
                                    isDisabled={busy || !!finished}
                                    validated={fieldError ? "error" : "default"}
                                />
                            </InputGroupItem>
                        </InputGroup>
                        <FormHelper
                            fieldId={nameId}
                            helperText={_("The name starts with postfix-. The new instance will remain disabled.")}
                            helperTextInvalid={fieldError}
                        />
                    </FormGroup>
                    {readiness === "initialize" && (
                        <Checkbox
                            id="initialize-postfix"
                            isChecked={consent}
                            onChange={(_, checked) => setConsent(checked)}
                            isDisabled={busy || !!finished}
                            label={_("Initialize multi-instance support on the primary")}
                            description={_("This changes the primary's multi-instance settings but does not start or reload Postfix.")}
                        />
                    )}
                </Form>
            </ModalBody>
            <ModalFooter>
                {!finished && (
                    <Button
                        variant="primary"
                        type="submit"
                        form="create-postfix-instance"
                        isLoading={busy}
                        isDisabled={!ready || busy}
                    >
                        {busy ? _("Creating…") : _("Create")}
                    </Button>
                )}
                <Button variant="link" onClick={close} isDisabled={busy}>{finished ? _("Close") : _("Cancel")}</Button>
            </ModalFooter>
        </Modal>
    );
}
