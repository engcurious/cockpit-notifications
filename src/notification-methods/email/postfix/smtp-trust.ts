/* SPDX-License-Identifier: LGPL-2.1-or-later */

import cockpit from 'cockpit';

import { isProcessError, resolvePaths } from './postfix-instances.js';

const _ = cockpit.gettext;
const options = { environ: ["LC_ALL=C"], superuser: "require" } satisfies cockpit.SpawnOptions;
export const trustParameters = [
    "smtp_tls_CAfile", "smtp_tls_CApath", "tls_append_default_CA", "tls_config_file", "tls_config_name",
    "queue_directory", "mail_owner",
] as const;
export type SmtpTrust = Record<typeof trustParameters[number], string> & { chroot: boolean };

const hashedCertificate = ".*/[0-9a-f]{8}\\.[0-9]+";

function literalPath(path: string) {
    return /^\/[a-zA-Z0-9_./+-]+$/.test(path) && path.split("/").slice(1)
            .every(part => part && part !== "." && part !== "..");
}

async function isSystemPath(configured: string, defaults: string[]) {
    const [actual] = await resolvePaths([configured], "-e");
    for (const path of defaults) {
        try {
            if ((await resolvePaths([path], "-e"))[0] === actual)
                return true;
        } catch (error) {
            // Some distributions provide only one of the standard aliases.
            if (!isProcessError(error, "exit_status", 1))
                throw error;
        }
    }
    return false;
}

function asMailOwner(owner: string, args: string[], err?: cockpit.SpawnOptions["err"]) {
    return cockpit.spawn(["runuser", "-u", owner, "--", ...args], err ? { ...options, err } : options);
}

async function jailedSystemPath(queue: string, path: string, owner: string) {
    const [root] = await resolvePaths([queue], "-e");
    if (root === "/")
        return null;
    const jailPath = root + path;
    if ((await resolvePaths([jailPath], "-e"))[0] !== jailPath)
        return null;

    // Host tools cannot resolve absolute symlinks as a chroot would. Accept only
    // regular hash entries copied from the host system trust directory.
    const entries = await asMailOwner(owner, ["find", "-P", jailPath, "-regextype", "posix-extended", "-maxdepth", "1",
        "-regex", hashedCertificate, "-printf", "%y %f\n"]);
    const names = entries.trimEnd().split("\n");
    if (names.length > 1024 || names.some(entry => !/^f [0-9a-f]{8}\.[0-9]+$/.test(entry)))
        return null;
    const files = names.map(entry => entry.slice(2));
    const copyPaths = [jailPath, path].flatMap(dir => files.map(name => `${dir}/${name}`));
    const output = await asMailOwner(owner, ["sha256sum", "--", ...copyPaths]);
    const hashes = output.trimEnd().split("\n")
            .map(line => line.slice(0, 64));
    if (hashes.length !== files.length * 2 || files.some((_name, index) => hashes[index] !== hashes[index + files.length]))
        return null;
    return jailPath;
}

export async function smtpTrustError(trust: SmtpTrust): Promise<string | undefined> {
    const { smtp_tls_CAfile: file, smtp_tls_CApath: path, tls_append_default_CA: append, mail_owner: owner, queue_directory: queue, chroot } = trust;
    if (append.toLowerCase() !== "no" || trust.tls_config_file !== "default" || trust.tls_config_name ||
        (file && !literalPath(file)) || (path && !literalPath(path)) ||
        (path && (!/^[a-zA-Z_][a-zA-Z0-9_.-]*\$?$/.test(owner) || (chroot && !literalPath(queue)))))
        return _("Certificate verification cannot be enabled with this Postfix CA configuration.");
    if (!file && !path)
        return _("Postfix does not have a CA file or CA directory configured.");

    let openSslDir;
    try {
        openSslDir = /^OPENSSLDIR: "(\/[^"]+)"$/m.exec(await cockpit.spawn(["openssl", "version", "-d"], options))?.[1];
    } catch (error) {
        if (isProcessError(error, "problem", "access-denied"))
            throw error;
    }
    if (!openSslDir)
        return _("Unable to identify the operating system CA store using OpenSSL.");

    if (file) {
        try {
            if (!await isSystemPath(file, [`${openSslDir}/cert.pem`, "/etc/ssl/certs/ca-certificates.crt"]))
                return _("The configured CA file is not a recognized operating system CA bundle.");
            // The SMTP client loads the CA file as root, before entering the jail.
            await cockpit.spawn(["test", "-f", file], options);
            await cockpit.spawn(["openssl", "verify", "-trusted", file, "-partial_chain", file], options);
        } catch (error) {
            if (isProcessError(error, "problem", "access-denied"))
                throw error;
            return _("Postfix's configured system CA file is missing, unreadable, or unusable.");
        }
    }

    if (path) {
        const unavailable = chroot
            ? _("Postfix's CA directory is not usable by the mail owner inside the SMTP chroot.")
            : _("Postfix's CA directory is missing or has no usable hashed CA certificates for the mail owner.");
        try {
            if (!await isSystemPath(path, [`${openSslDir}/certs`]))
                return _("The configured CA directory is not the operating system OpenSSL trust directory.");
            const caPath = chroot ? await jailedSystemPath(queue, path, owner) : path;
            if (!caPath)
                return unavailable;
            const help = await asMailOwner(owner, ["openssl", "verify", "-help"], "out");
            const noStore = /^\s*-no-CAstore(?:\s|$)/m.test(help);
            if (!noStore && /^\s*-CAstore(?:\s|$)/m.test(help))
                return unavailable;
            // OpenSSL 3.0 can also consult a default store; 1.1.1 has no store option.
            const certificate = await asMailOwner(owner, ["find", "-L", caPath, "-regextype", "posix-extended", "-maxdepth", "1",
                "-type", "f", "-regex", hashedCertificate, "-exec", "openssl", "verify",
                "-no-CAfile", ...(noStore ? ["-no-CAstore"] : []), "-CApath", caPath, "-partial_chain", "{}", ";",
                "-print", "-quit"]);
            if (!certificate.trim())
                return unavailable;
        } catch (error) {
            if (isProcessError(error, "problem", "access-denied"))
                throw error;
            return unavailable;
        }
    }
    return undefined;
}
