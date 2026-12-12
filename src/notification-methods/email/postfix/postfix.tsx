/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

export const Postfix = () => {
    return (
        <Flex component="li" alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
            <strong>Postfix</strong>
            <FlexItem align={{ default: 'alignRight' }}>
                <Button variant="secondary" isDisabled>{_("Configure")}</Button>
            </FlexItem>
        </Flex>
    );
};
