/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useRef } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';
import { EnvelopeIcon } from '@patternfly/react-icons/dist/esm/icons/envelope-icon.js';

import cockpit from 'cockpit';
import { install_dialog } from 'cockpit-components-install-dialog.jsx';
import { useDialogs } from 'dialogs.jsx';
import { superuser } from 'superuser';

import { EmailDialog } from './email-dialog.jsx';
import { postfixPackage } from './postfix/postfix.jsx';
import { PostfixSmtpDialog } from './postfix/smtp-dialog.jsx';

const _ = cockpit.gettext;

export const Email = () => {
    const Dialogs = useDialogs();
    const opener = useRef<HTMLButtonElement>(null);
    const installing = useRef(false);

    function showEmailDialog(installationError = false) {
        Dialogs.show(
            <EmailDialog
                onInstallPostfix={installPostfix}
                installationError={installationError}
                onConfigurePostfix={() => {
                    Dialogs.close();
                    Dialogs.show(
                        <PostfixSmtpDialog
                            onCancel={() => {
                                // Give the new Email focus trap the page opener as its return target.
                                flushSync(() => Dialogs.close());
                                opener.current?.focus();
                                showEmailDialog(installationError);
                            }}
                        />
                    );
                }}
            />
        );
    }

    async function installPostfix() {
        if (installing.current || !superuser.allowed)
            return;

        installing.current = true;
        // The installer uses a separate React root. Unmount Email before opening it.
        flushSync(() => Dialogs.close());

        let installationError = false;
        try {
            await install_dialog(postfixPackage, {});
        } catch (error) {
            // The shared dialog rejects without a value when the user cancels.
            if (error !== undefined) {
                console.warn("Unable to open the software installation dialog:", error);
                installationError = true;
            }
        } finally {
            installing.current = false;
        }

        if (opener.current) {
            opener.current.focus();
            showEmailDialog(installationError);
        }
    }

    return (
        <Flex component="li" alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
            <Flex alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
                <EnvelopeIcon />
                <strong>{_("Email")}</strong>
            </Flex>
            <FlexItem align={{ default: 'alignRight' }}>
                <Button
                    id="email-configure"
                    ref={opener}
                    variant="secondary"
                    aria-haspopup="dialog"
                    onClick={() => {
                        if (!installing.current)
                            showEmailDialog();
                    }}
                >
                    {_("Configure")}
                </Button>
            </FlexItem>
        </Flex>
    );
};
