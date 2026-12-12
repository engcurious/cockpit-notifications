/* SPDX-License-Identifier: LGPL-2.1-or-later */

import cockpit from 'cockpit';

const options = { environ: ["LC_ALL=C"], err: "ignore" } satisfies cockpit.SpawnOptions;
const postmulti = "/usr/sbin/postmulti";
const parameters = [
    "relayhost", "transport_maps", "default_transport", "relay_transport", "sender_dependent_relayhost_maps",
    "sender_dependent_default_transport_maps", "smtp_fallback_relay", "fallback_relay",
    "smtp_tls_security_level", "smtp_tls_wrappermode", "smtp_use_tls", "smtp_enforce_tls", "smtp_tls_policy_maps", "smtp_tls_per_site",
    "smtp_sasl_auth_enable", "smtp_sender_dependent_authentication",
] as const;

function parseInstances(output: string) {
    const lines = output.trimEnd().split("\n");
    return lines.map(line => {
        // The directory is the last column and can contain spaces.
        const match = /^(\S+)\s+\S+\s+[yn]\s+(\/.*)$/.exec(line);
        if (!match)
            throw new Error("Unexpected Postfix instance listing");
        return { name: match[1], directory: match[2] };
    });
}

export function discoverInstances() {
    const listing = cockpit.spawn([postmulti, "-l", "-a"], options);
    // "-" selects the primary even if it has a name or is not the first result.
    const primaryListing = cockpit.spawn([postmulti, "-l", "-i", "-"], options);
    const result = Promise.all([listing, primaryListing]).then(([output, primaryOutput]) => {
        const instances = parseInstances(output);
        const [primary, ...other] = parseInstances(primaryOutput);
        const directories = new Set(instances.map(instance => instance.directory));
        if (other.length || directories.size !== instances.length || !directories.has(primary.directory))
            throw new Error("Inconsistent Postfix instance listings");
        return { instances, primary: primary.directory };
    });
    return {
        result,
        cancel: () => {
            for (const process of [listing, primaryListing]) {
                if (process.state() === "pending")
                    process.close("cancelled");
            }
        },
    };
}

function parseSettings(output: string) {
    const lines = output.split("\n");
    const values = Object.fromEntries(parameters.map(parameter => {
        const prefix = `${parameter} =`;
        const line = lines.find(line => line.startsWith(prefix));
        if (line === undefined)
            throw new Error(`Missing Postfix parameter: ${parameter}`);
        return [parameter, line.slice(prefix.length).trim()];
    }));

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
    let encryption: "" | "none" | "may" | "encrypt" | "implicit" | null = null;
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
    return { destination, tls: encryption === null ? null : { encryption, verification }, authentication };
}

export function readSmtpSettings(directory: string) {
    // Query only the allowlist without expanding macros or reading password maps.
    const process = cockpit.spawn(["/usr/sbin/postconf", "-c", directory, ...parameters], options);
    return {
        result: Promise.resolve(process).then(parseSettings),
        cancel: () => {
            if (process.state() === "pending")
                process.close("cancelled");
        },
    };
}
