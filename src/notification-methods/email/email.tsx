/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';
import { EnvelopeIcon } from '@patternfly/react-icons/dist/esm/icons/envelope-icon.js';

import cockpit from 'cockpit';
import { useDialogs } from 'dialogs.jsx';

import { EmailDialog } from './email-dialog.jsx';

const _ = cockpit.gettext;

export const Email = () => {
    const Dialogs = useDialogs();

    return (
        <Flex component="li" alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
            <Flex alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
                <EnvelopeIcon />
                <strong>{_("Email")}</strong>
            </Flex>
            <FlexItem align={{ default: 'alignRight' }}>
                <Button
                    id="email-configure"
                    variant="secondary"
                    aria-haspopup="dialog"
                    onClick={() => Dialogs.show(<EmailDialog />)}
                >
                    {_("Configure")}
                </Button>
            </FlexItem>
        </Flex>
    );
};
