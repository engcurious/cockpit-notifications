/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { StorageDomainIcon } from '@patternfly/react-icons/dist/esm/icons/storage-domain-icon.js';

import cockpit from 'cockpit';

import { SourceRow } from '../source-row.jsx';

const _ = cockpit.gettext;

export const SoftwareRaid = () => {
    return <SourceRow icon={<StorageDomainIcon />} label={_("Software RAID (mdadm)")} />;
};
