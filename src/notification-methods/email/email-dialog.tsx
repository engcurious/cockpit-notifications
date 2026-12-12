/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@patternfly/react-core/dist/esm/components/Modal/index.js';
import { Title } from '@patternfly/react-core/dist/esm/components/Title/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { useDialogs } from 'dialogs.jsx';

import { Postfix } from './postfix/postfix.jsx';

const _ = cockpit.gettext;

export const EmailDialog = ({ onInstallPostfix, onConfigurePostfix, installationError }: {
    onInstallPostfix: () => void;
    onConfigurePostfix: () => void;
    installationError: boolean;
}) => {
    const { close: handleClose } = useDialogs();

    return (
        <Modal
            id="email-configuration-dialog"
            aria-labelledby="email-configuration-title"
            position="top"
            variant="medium"
            isOpen
            onClose={handleClose}
        >
            <ModalHeader title={_("Email configuration")} labelId="email-configuration-title" />
            <ModalBody>
                <Stack hasGutter>
                    {installationError &&
                        <Alert variant="danger" isInline title={_("Unable to open the software installation dialog")} />}
                    <Title headingLevel="h2" size="lg">{_("Delivery providers")}</Title>
                    <Stack component="ul" role="list" hasGutter>
                        <Postfix onInstall={onInstallPostfix} onConfigure={onConfigurePostfix} />
                    </Stack>
                </Stack>
            </ModalBody>
            <ModalFooter>
                <Button variant="secondary" onClick={handleClose}>{_("Close")}</Button>
            </ModalFooter>
        </Modal>
    );
};
