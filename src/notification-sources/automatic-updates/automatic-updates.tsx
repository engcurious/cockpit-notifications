/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { SyncAltIcon } from '@patternfly/react-icons/dist/esm/icons/sync-alt-icon.js';

import cockpit from 'cockpit';

import { SourceRow } from '../source-row.jsx';

const _ = cockpit.gettext;

export const AutomaticUpdates = () => {
    return <SourceRow icon={<SyncAltIcon />} label={_("Automatic updates")} />;
};
