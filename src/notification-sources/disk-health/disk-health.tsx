/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React from 'react';
import { HeartbeatIcon } from '@patternfly/react-icons/dist/esm/icons/heartbeat-icon.js';

import cockpit from 'cockpit';

import { SourceRow } from '../source-row.jsx';

const _ = cockpit.gettext;

export const DiskHealth = () => {
    return <SourceRow icon={<HeartbeatIcon />} label={_("Disk health (smartd)")} />;
};
