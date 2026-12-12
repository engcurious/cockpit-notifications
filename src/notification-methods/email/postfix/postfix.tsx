/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Tooltip } from '@patternfly/react-core/dist/esm/components/Tooltip/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { fsinfo } from 'cockpit/fsinfo';
import { getPackageManager } from 'packagemanager';
import { superuser } from 'superuser';

import '@patternfly/patternfly/utilities/Text/text.css';

const _ = cockpit.gettext;
export const postfixPackage = "postfix";
const mainConfigPath = "/etc/postfix/main.cf";
const savedConfigPath = "/etc/postfix/main.cf.rpmsave";

type InstallationStatus = "checking" | "installed" | "missing" | "error";
type ConfigurationStatus = "existing" | "saved" | "error";

function subscribeToSuperuser(callback: () => void) {
    superuser.addEventListener("changed", callback);
    return () => superuser.removeEventListener("changed", callback);
}

async function isNonEmptyFile(path: string) {
    try {
        const { type, size } = await fsinfo(path, ["type", "size"]);
        if (type === undefined)
            throw new Error(`Missing file type for ${path}`);
        if (type !== "reg")
            return false;
        if (typeof size !== "number")
            throw new Error(`Missing file size for ${path}`);
        return size > 0;
    } catch (error) {
        if (error && typeof error === "object" && "errno" in error && error.errno === "ENOENT")
            return false;
        throw error;
    }
}

export const Postfix = ({ onInstall, onConfigure }: { onInstall: () => void; onConfigure: () => void }) => {
    const [status, setStatus] = useState<InstallationStatus>("checking");
    const [configuration, setConfiguration] = useState<ConfigurationStatus | null>(null);
    const administrativeAccess = useSyncExternalStore(subscribeToSuperuser, () => superuser.allowed);
    const restricted = administrativeAccess === false;
    const statusText = {
        checking: _("Checking installation…"),
        installed: _("Installed"),
        missing: _("Not installed"),
        error: _("Unable to determine installation status"),
    }[status];
    const configurationText = configuration === "error"
        ? _("Unable to check for non-empty Postfix files")
        : configuration && cockpit.format(_("Non-empty file found: $0"),
                                          configuration === "existing" ? mainConfigPath : savedConfigPath);

    useEffect(() => {
        let active = true;

        async function checkConfiguration() {
            try {
                const existing = await isNonEmptyFile(mainConfigPath);
                if (!active)
                    return;
                const saved = !existing && await isNonEmptyFile(savedConfigPath);
                if (active)
                    setConfiguration(existing ? "existing" : saved ? "saved" : null);
            } catch (error) {
                if (active) {
                    console.warn("Unable to check for non-empty Postfix files:", error);
                    setConfiguration("error");
                }
            }
        }

        async function checkInstallation() {
            try {
                const packageManager = await getPackageManager();
                if (!active)
                    return;
                const installed = await packageManager.is_installed([postfixPackage]);
                if (active) {
                    setStatus(installed ? "installed" : "missing");
                    if (!installed)
                        await checkConfiguration();
                }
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

    const installButton = (
        <Button
            variant="secondary"
            aria-haspopup="dialog"
            isDisabled={administrativeAccess === null}
            isAriaDisabled={restricted}
            onClick={onInstall}
        >
            {_("Install")}
        </Button>
    );

    return (
        <Flex component="li" alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
            <Stack>
                <strong>Postfix</strong>
                <Stack role="status">
                    <span>{statusText}</span>
                    {configurationText && <span className="pf-v6-u-text-color-status-danger">{configurationText}</span>}
                </Stack>
            </Stack>
            <FlexItem align={{ default: 'alignRight' }}>
                {status !== "missing"
                    ? (
                        <Button
                            variant="secondary"
                            aria-haspopup="dialog"
                            isDisabled={status !== "installed"}
                            onClick={onConfigure}
                        >
                            {_("Configure")}
                        </Button>
                    )
                    : restricted
                        ? <Tooltip content={_("Administrative access is required to install Postfix")}>{installButton}</Tooltip>
                        : installButton}
            </FlexItem>
        </Flex>
    );
};
