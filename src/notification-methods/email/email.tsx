/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { DescriptionListDescription, DescriptionListGroup, DescriptionListTerm } from '@patternfly/react-core/dist/esm/components/DescriptionList/index.js';
import { EnvelopeIcon } from '@patternfly/react-icons/dist/esm/icons/envelope-icon.js';

import cockpit from 'cockpit';

const _ = cockpit.gettext;

export const Email = () => {
    return (
        <DescriptionListGroup>
            <DescriptionListTerm icon={<EnvelopeIcon />}>{_("Email")}</DescriptionListTerm>
            <DescriptionListDescription>
                {/* Keep configuration disabled until Email supports a delivery provider. */}
                <Button variant="secondary" isDisabled>{_("Configure")}</Button>
            </DescriptionListDescription>
        </DescriptionListGroup>
    );
};
