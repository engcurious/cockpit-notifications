/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useEffect, useState } from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { getPackageManager } from 'packagemanager';

const _ = cockpit.gettext;

type InstallationStatus = "checking" | "installed" | "missing" | "error";

export const Postfix = () => {
    const [status, setStatus] = useState<InstallationStatus>("checking");
    const statusText = {
        checking: _("Checking installation…"),
        installed: _("Installed"),
        missing: _("Not installed"),
        error: _("Unable to determine installation status"),
    }[status];

    useEffect(() => {
        let active = true;

        async function checkInstallation() {
            try {
                const packageManager = await getPackageManager();
                if (!active)
                    return;
                const installed = await packageManager.is_installed(["postfix"]);
                if (active)
                    setStatus(installed ? "installed" : "missing");
            } catch (error) {
                if (active) {
                    console.warn("Unable to determine Postfix installation status:", error);
                    setStatus("error");
                }
            }
        }

        checkInstallation();
        return () => { active = false };
    }, []);

    return (
        <Flex component="li" alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
            <Stack>
                <strong>Postfix</strong>
                <span role="status">{statusText}</span>
            </Stack>
            <FlexItem align={{ default: 'alignRight' }}>
                <Button variant="secondary" isDisabled>{status === "missing" ? _("Install") : _("Configure")}</Button>
            </FlexItem>
        </Flex>
    );
};
