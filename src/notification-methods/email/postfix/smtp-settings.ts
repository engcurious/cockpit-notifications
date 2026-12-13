/* SPDX-License-Identifier: LGPL-2.1-or-later */

import cockpit from 'cockpit';
import { fsinfo } from 'cockpit/fsinfo';

import { discoverInstances, isProcessError, resolvePaths, selinuxEnabled } from './postfix-instances.js';
import { smtpTrustError, trustParameters } from './smtp-trust.js';

const _ = cockpit.gettext;
const postconf = "/usr/sbin/postconf";
const options = { environ: ["LC_ALL=C"], err: "ignore" } satisfies cockpit.SpawnOptions;
const privileged = { environ: options.environ, superuser: "require" } as const;
const savedParameters = ["relayhost", "smtp_tls_security_level", "smtp_tls_wrappermode"] as const;
const parameters = [
    ...savedParameters, "transport_maps", "default_transport", "relay_transport", "sender_dependent_relayhost_maps",
    "sender_dependent_default_transport_maps", "smtp_fallback_relay", "fallback_relay",
    "smtp_use_tls", "smtp_enforce_tls", "smtp_tls_policy_maps", "smtp_tls_per_site",
    "smtp_sasl_auth_enable", "smtp_sender_dependent_authentication",
] as const;

const extraPolicy = ["smtp_tls_verify_cert_match", "smtp_tls_secure_cert_match", "smtp_tls_trust_anchor_file"] as const;
const duplicateSetting = new RegExp(`\\boverriding earlier entry:\\s*(?:${savedParameters.join("|")})\\s*=`);

export type Encryption = "" | "none" | "may" | "encrypt" | "implicit";
type SmtpChanges = (readonly [typeof savedParameters[number], string])[];
const outboundFields = ["smtp/unix/command", "relay/unix/command", "smtp/unix/chroot", "relay/unix/chroot"] as const;

export function requiresTls(encryption: Encryption) {
    return encryption === "encrypt" || encryption === "implicit";
}

function readValues<K extends string>(output: string, keys: readonly K[]) {
    const lines = output.split("\n");
    return Object.fromEntries(keys.map(parameter => {
        const prefix = `${parameter} =`;
        const line = lines.find(line => line.startsWith(prefix));
        if (line === undefined)
            throw new Error(`Missing Postfix parameter: ${parameter}`);
        return [parameter, line.slice(prefix.length).trim()];
    })) as Record<K, string>;
}

function parseSettings(output: string) {
    const values = readValues(output, parameters);
    // Preserve brackets (no MX lookup). Leave service names, macros, and destination lists unrepresented.
    const relay = /^(?<server>\[[\w.:-]+\]|[a-z0-9][a-z0-9.-]*)(?::(?<port>[0-9]+))?$/i.exec(values.relayhost)?.groups;
    const port = relay?.port ?? "";
    const customRouting = values.transport_maps || values.sender_dependent_relayhost_maps ||
        values.sender_dependent_default_transport_maps || values.default_transport !== "smtp" ||
        values.relay_transport !== "relay" || values.fallback_relay ||
        (values.smtp_fallback_relay && values.smtp_fallback_relay !== "$fallback_relay");
    const destination = customRouting || (values.relayhost && (!relay || (port && (Number(port) < 1 || Number(port) > 65535))))
        ? null
        : { server: relay?.server ?? "", port };

    const level = values.smtp_tls_security_level.toLowerCase();
    const wrapper = values.smtp_tls_wrappermode.toLowerCase();
    // Mandatory transport encryption and server identity verification are separate.
    const verification = level === "verify" || level === "secure" ? level : null;
    let encryption: Encryption | null = null;
    if (!values.smtp_tls_policy_maps && !values.smtp_tls_per_site) {
        if (level === "encrypt" || verification)
            encryption = wrapper === "yes" ? "implicit" : wrapper === "no" ? "encrypt" : null;
        else if (wrapper === "no") {
            if (level === "none" || level === "may")
                encryption = level;
            else if (!level && values.smtp_use_tls.toLowerCase() === "no" && values.smtp_enforce_tls.toLowerCase() === "no")
                encryption = "";
        }
    }

    const sasl = values.smtp_sasl_auth_enable.toLowerCase();
    const authentication = values.smtp_sender_dependent_authentication.toLowerCase() === "no" &&
        (sasl === "yes" || sasl === "no")
        ? sasl === "yes"
        : null;
    return { destination, tls: encryption === null ? null : { encryption, verification }, authentication, values };
}

type Settings = ReturnType<typeof parseSettings>;

export function readSmtpSettings(directory: string) {
    // Query only the allowlist without expanding macros or reading password maps.
    const process = cockpit.spawn([postconf, "-c", directory, ...parameters], options);
    return {
        result: Promise.resolve(process).then(parseSettings),
        cancel: () => {
            if (process.state() === "pending")
                process.close("cancelled");
        },
    };
}

function hostType(server: string) {
    const bracketed = server.startsWith("[") && server.endsWith("]");
    const host = bracketed ? server.slice(1, -1) : server;
    if (/^[0-9.]+$/.test(host))
        return bracketed && /^(?:(?:0|[1-9][0-9]{0,2})\.){3}(?:0|[1-9][0-9]{0,2})$/.test(host) &&
            host.split(".").every(part => Number(part) <= 255)
            ? "address"
            : null;
    const name = host.replace(/\.$/, "");
    return name.length <= 253 && name.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
        ? bracketed ? "direct" : "mx"
        : null;
}

export function validateRelay(server: string, port: string, tls: NonNullable<Settings["tls"]>) {
    const host = hostType(server);
    if (server && (!host || /\s/.test(server)))
        return _("Enter a DNS hostname, optionally in brackets, or an IPv4 address in brackets.");
    if (port && (!server || port.length > 5 || /[^0-9]/.test(port) || Number(port) < 1 || Number(port) > 65535))
        return _("Enter a relay host and a port from 1 to 65535.");
    if (tls.verification && host !== "direct")
        return _("Certificate verification requires a bracketed DNS hostname.");
    if (tls.encryption === "implicit" && ((!host || host === "mx") || !port))
        return _("Implicit TLS requires a bracketed relay host and an explicit port.");
    return undefined;
}

class UnsupportedRelay extends Error {}
class RelayConflict extends Error {}

const unsupported = () => _("This instance has settings that make it unsafe to edit SMTP settings in this form.");
const changed = () => _("The Postfix configuration changed. Reload the settings before saving.");
const pendingSaves = new Set<string>();

export function getSmtpChanges(settings: Settings, server: string, port: string, encryption: Encryption, verify: boolean) {
    const { destination, tls, values } = settings;
    if (!destination || !tls || (encryption === "" && tls.encryption !== ""))
        return { error: unsupported() };
    if (verify && !requiresTls(encryption))
        return { error: _("Certificate verification requires mandatory encryption.") };
    const verification = verify ? tls.verification ?? "secure" : null;
    const error = validateRelay(server, port, { verification, encryption });
    if (error)
        return { error };

    // An unchanged default or verification policy must not become an explicit TLS setting.
    const proposed = {
        relayhost: port ? `${server}:${port}` : server,
        smtp_tls_security_level: verification ?? (encryption === "implicit" ? "encrypt" : encryption),
        smtp_tls_wrappermode: encryption === "implicit" ? "yes" : "no",
    };
    const changes: SmtpChanges = savedParameters
            .filter(key => proposed[key] !== (key === "relayhost" ? values[key] : values[key].toLowerCase()))
            .map(key => [key, proposed[key]]);
    return { changes, verify };
}

async function configurationRevision(directory: string, selinux: boolean, afterWrite = false) {
    const main = `${directory}/main.cf`;
    const master = `${directory}/master.cf`;
    const temporary = `${main}.tmp`;
    const parents = directory.split("/").slice(1)
            .map((_part, index, parts) => "/" + parts.slice(0, index + 1).join("/"));
    if ((await resolvePaths([directory], "-e"))[0] !== directory)
        throw new UnsupportedRelay(unsupported());

    // postconf creates a replacement inode. Only write in trusted directories with standard metadata.
    const metadata = (await cockpit.spawn(["stat", "-c", "%f %u %g %h %d:%i", "--", ...parents, main, master], privileged)).trim();
    const entries = metadata.split("\n").map(line => line.split(" "));
    if (entries.length !== parents.length + 2 || entries.some(([mode, uid, gid, links], index) => {
        const bits = Number.parseInt(mode, 16);
        return uid !== "0" || gid !== "0" || (index < parents.length
            ? (bits & 0o170000) !== 0o040000 || Boolean(bits & 0o7022)
            : bits !== 0o100644 || links !== "1");
    }))
        throw new UnsupportedRelay(unsupported());
    const attributes = await cockpit.spawn(["getfattr", "--absolute-names", "-m", "-", "--", directory, main], privileged);
    if (attributes.split("\n").some(line => line && !line.startsWith("# file: ") && line !== "security.selinux"))
        throw new UnsupportedRelay(unsupported());

    try {
        await fsinfo(temporary, ["type"], { superuser: "require", follow: false });
        throw new UnsupportedRelay(_("Postfix already has a temporary configuration file. Check for another editor or an interrupted write."));
    } catch (error) {
        if (!(error && typeof error === "object" && "errno" in error && error.errno === "ENOENT"))
            throw error;
    }

    let label = "";
    if (selinux) {
        // Ignore the SELinux user; retain the policy type and range.
        const context = (value: string) => value.split(":").slice(1)
                .join(":");
        const labels = await cockpit.spawn(["matchpathcon", "-n", main, temporary], privileged);
        const [expected, tempLabel] = labels.trim().split("\n")
                .map(context);
        const readLabel = async () => context((await cockpit.spawn(["stat", "-c", "%C", "--", main], privileged)).trim());
        label = await readLabel();
        if (afterWrite && expected && expected === tempLabel && label !== expected) {
            await cockpit.spawn(["restorecon", "--", main], privileged);
            label = await readLabel();
        }
        if (!label || label !== expected || expected !== tempLabel)
            throw new UnsupportedRelay(_("The Postfix file or its replacement does not have the expected SELinux label."));
    }
    const hashes = await cockpit.spawn(["sha256sum", "--", main, master], privileged);
    return JSON.stringify([metadata, label, hashes]);
}

export async function prepareSmtpEdit(directory: string, settings: Settings) {
    if (!settings.destination || !settings.tls || settings.authentication !== false ||
        settings.values.smtp_use_tls.toLowerCase() !== "no" || settings.values.smtp_enforce_tls.toLowerCase() !== "no" ||
        validateRelay(settings.destination.server, settings.destination.port, settings.tls))
        throw new UnsupportedRelay(unsupported());

    const selinux = await selinuxEnabled();
    const revision = await configurationRevision(directory, selinux);
    const [current, extra, overrides, repeatedSetting] = await Promise.all([
        readSmtpSettings(directory).result,
        cockpit.spawn([postconf, "-c", directory, ...extraPolicy, ...trustParameters], privileged),
        cockpit.spawn([postconf, "-c", directory, "-P", "-H"], privileged),
        new Promise<boolean>((resolve, reject) => {
            cockpit.spawn([postconf, "-c", directory, "-n", ...savedParameters], { ...privileged, err: "message" })
                    .done((_output, diagnostics) => resolve(duplicateSetting.test(diagnostics ?? "")))
                    .fail(reject);
        }),
    ]);
    const policy = readValues(extra, extraPolicy);
    const managed = new Set<string>([...parameters, ...extraPolicy, ...trustParameters]);
    if (repeatedSetting || policy.smtp_tls_trust_anchor_file || policy.smtp_tls_verify_cert_match !== "hostname" ||
        !/^nexthop\s*,\s*dot-nexthop$/.test(policy.smtp_tls_secure_cert_match) ||
        overrides.trim().split("\n")
                .some(line => {
                    const [service, type, parameter] = line.split("/");
                    return managed.has(parameter) || (type === "unix" && (service === "smtp" || service === "relay") &&
                /^(smtp_tls_|smtp_sasl_|tls_)/.test(parameter));
                }))
        throw new UnsupportedRelay(unsupported());
    const fields = readValues(await cockpit.spawn([postconf, "-c", directory, "-F", ...outboundFields], privileged), outboundFields);
    const chrootFlags = [fields["smtp/unix/chroot"], fields["relay/unix/chroot"]];
    if ([fields["smtp/unix/command"], fields["relay/unix/command"]].some(command => !/^smtp(?:\s+-o\s+syslog_name=\S+)?$/.test(command)) ||
        chrootFlags.some(flag => flag !== "n" && flag !== "y" && flag !== "-"))
        throw new UnsupportedRelay(unsupported());
    // Postfix 3.x defaults an unspecified master.cf chroot field to "n".
    const trust = { ...readValues(extra, trustParameters), chroot: chrootFlags.includes("y") };
    const trustIssue = await smtpTrustError(trust);
    if (JSON.stringify(current.values) !== JSON.stringify(settings.values) ||
        revision !== await configurationRevision(directory, selinux))
        throw new RelayConflict(changed());
    return { revision, selinux, trust, trustIssue };
}

export function smtpPreflightMessage(error: unknown) {
    if (error instanceof UnsupportedRelay || error instanceof RelayConflict)
        return error.message;
    if (isProcessError(error, "problem", "access-denied"))
        return _("Administrative access is required to save Postfix settings.");
    console.warn("Unable to check whether the Postfix configuration can be edited");
    return _("Unable to check whether the Postfix configuration can be edited. See the system journal for details.");
}

export async function saveSmtpSettings(directory: string, baseline: Awaited<ReturnType<typeof prepareSmtpEdit>>,
    { changes, verify }: { changes: SmtpChanges; verify: boolean }) {
    if (pendingSaves.has(directory))
        return _("Another save for this Postfix instance is in progress.");
    pendingSaves.add(directory);
    let phase: "preflight" | "write" | "verify" = "preflight";
    try {
        const list = await discoverInstances(true).result;
        if (!list.instances.some(instance => instance.directory === directory))
            throw new RelayConflict(changed());
        if (verify) {
            const trustIssue = await smtpTrustError(baseline.trust);
            if (trustIssue)
                return trustIssue;
        }
        if (baseline.revision !== await configurationRevision(directory, baseline.selinux))
            throw new RelayConflict(changed());
        phase = "write";
        await cockpit.spawn([postconf, "-c", directory, "-e", ...changes.map(([key, value]) => `${key}=${value}`)], privileged);
        phase = "verify";
        const keys = changes.map(([key]) => key);
        const output = await cockpit.spawn([postconf, "-c", directory, "-n", ...keys], privileged);
        const actual = readValues(output, keys);
        if (changes.some(([key, value]) => actual[key] !== value))
            throw new Error("Postfix SMTP settings did not match the requested values");
        await configurationRevision(directory, baseline.selinux, true);
        return undefined;
    } catch (error) {
        if (phase === "preflight")
            return smtpPreflightMessage(error);
        if (phase === "write" && isProcessError(error, "problem", "access-denied"))
            return smtpPreflightMessage(error);
        console.warn("Unable to save or verify the Postfix SMTP configuration:", phase);
        return phase === "write"
            ? _("Unable to write Postfix SMTP settings. Reload the settings and check the system journal before retrying.")
            : _("Postfix wrote the configuration, but the SMTP settings or file metadata could not be verified. Reload the settings before retrying.");
    } finally {
        pendingSaves.delete(directory);
    }
}
