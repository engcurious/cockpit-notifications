/* SPDX-License-Identifier: LGPL-2.1-or-later */

import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Alert } from '@patternfly/react-core/dist/esm/components/Alert/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Tooltip } from '@patternfly/react-core/dist/esm/components/Tooltip/index.js';
import { Flex, FlexItem } from '@patternfly/react-core/dist/esm/layouts/Flex/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { fsinfo } from 'cockpit/fsinfo';
import { install_dialog } from 'cockpit-components-install-dialog.jsx';
import { getPackageManager } from 'packagemanager';
import { superuser } from 'superuser';

import '@patternfly/patternfly/utilities/Text/text.css';

const _ = cockpit.gettext;
const postfixPackage = "postfix";
const mainConfigPath = "/etc/postfix/main.cf";
const savedConfigPath = "/etc/postfix/main.cf.rpmsave";

type InstallationStatus = "checking" | "installed" | "missing" | "error";
type ConfigurationStatus = "existing" | "saved" | "error";

// The shared installer can outlive the Email page during browser history navigation.
let pendingInstall: Promise<boolean> | null = null;

function subscribeToSuperuser(callback: () => void) {
    superuser.addEventListener("changed", callback);
    return () => superuser.removeEventListener("changed", callback);
}

export function useAdministrativeAccess() {
    return useSyncExternalStore(subscribeToSuperuser, () => superuser.allowed);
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

export const Postfix = () => {
    const [status, setStatus] = useState<InstallationStatus>("checking");
    const [configuration, setConfiguration] = useState<ConfigurationStatus | null>(null);
    const [installation, setInstallation] = useState(pendingInstall);
    const [installationError, setInstallationError] = useState(false);
    const administrativeAccess = useAdministrativeAccess();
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
            if (installation) {
                const failed = await installation;
                if (!active)
                    return;
                setInstallationError(failed);
                setStatus("checking");
                setConfiguration(null);
                // The installer blurs its opener; the action itself may change after detection.
                if (document.hasFocus() && document.activeElement === document.body)
                    document.getElementById("postfix-provider")?.focus();
            }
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
    }, [installation]);

    const openInstaller = useCallback(() => {
        if (pendingInstall || !superuser.allowed)
            return;
        setInstallationError(false);
        pendingInstall = install_dialog(postfixPackage, {})
                .then(() => false, error => {
                    // The shared dialog rejects without a value when cancelled.
                    if (error === undefined)
                        return false;
                    console.warn("Unable to open the software installation dialog:", error);
                    return true;
                })
                .finally(() => {
                    pendingInstall = null;
                });
        setInstallation(pendingInstall);
    }, []);

    const installButton = (
        <Button
            variant="secondary"
            aria-haspopup="dialog"
            isDisabled={administrativeAccess === null}
            isAriaDisabled={restricted}
            onClick={openInstaller}
        >
            {_("Install")}
        </Button>
    );

    return (
        <Stack hasGutter id="postfix-provider" tabIndex={-1} role="group" aria-label="Postfix">
            {installationError && <Alert variant="danger" isInline title={_("Unable to open the software installation dialog")} />}
            <Flex alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapSm' }}>
                <Stack>
                    <strong>Postfix</strong>
                    <Stack role="status">
                        <span>{statusText}</span>
                        {configurationText && <span className="pf-v6-u-text-color-status-danger">{configurationText}</span>}
                    </Stack>
                </Stack>
                <FlexItem align={{ default: 'alignRight' }}>
                    {status === "installed"
                        ? <Button variant="secondary" component="a" href="#/email/postfix">{_("Configure")}</Button>
                        : status === "missing"
                            ? restricted
                                ? <Tooltip content={_("Administrative access is required to install Postfix")}>{installButton}</Tooltip>
                                : installButton
                            : <Button variant="secondary" isDisabled>{_("Configure")}</Button>}
                </FlexItem>
            </Flex>
        </Stack>
    );
};
