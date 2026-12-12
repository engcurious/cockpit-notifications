/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

interface SourceRowProps {
    icon: React.ReactNode;
    label: string;
}

export const SourceRow = ({ icon, label }: SourceRowProps) => {
    return (
        <Flex component="li" alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
            <Flex alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }} flexWrap={{ default: 'nowrap' }}>
                {icon}
                <strong>{label}</strong>
            </Flex>
            <FlexItem align={{ default: 'alignRight' }}>
                <Button variant="secondary" isDisabled>{_("Configure")}</Button>
            </FlexItem>
        </Flex>
    );
};
