/* SPDX-License-Identifier: LGPL-2.1-or-later */

import cockpit from 'cockpit';

// Keep postconf values and diagnostics on the host: inline and static maps can contain credentials.
const authenticationProbe = String.raw`
set -eu
exec 2>/dev/null
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
unset MAIL_VERBOSE SASL_PATH SASL_CONF_PATH

postconf=/usr/sbin/postconf
sasl=$("$postconf" -c "$1" -A)
mechanisms=
case "$sasl" in
    *cyrus*)
        if command -v saslpluginviewer >/dev/null; then
            mechanisms=$(saslpluginviewer -c -e ssf=128) || mechanisms=
        elif command -v pluginviewer >/dev/null; then
            mechanisms=$(pluginviewer -c -e ssf=128) || mechanisms=
        fi
        ;;
esac

{
    printf '@@sasl\n%s\n@@maps\n' "$sasl"
    "$postconf" -c "$1" -m || exit 1
    printf '@@values\n'
    "$postconf" -c "$1" -x default_database_type || exit 1
    "$postconf" -c "$1" cyrus_sasl_config_path \
        smtp_sasl_auth_enable smtp_sasl_type smtp_sasl_password_maps smtp_sender_dependent_authentication \
        smtp_sasl_path smtp_sasl_security_options smtp_sasl_tls_security_options \
        smtp_sasl_tls_verified_security_options smtp_sasl_mechanism_filter || exit 1
    printf '@@explicit\n'
    "$postconf" -c "$1" -n -H || exit 1
    printf '@@overrides\n'
    "$postconf" -c "$1" -P -H || exit 1
    printf '@@mechanisms\n%s\n@@complete\n' "$mechanisms"
} | awk '
    /^@@(sasl|maps|values|explicit|overrides|mechanisms|complete)$/ { section = $0; next }
    section == "@@sasl" && $0 == "cyrus" { cyrus = 1 }
    section == "@@maps" && /^(hash|lmdb)$/ { backends[$0] = 1 }
    section == "@@values" && /^smtp_sasl_password_maps =/ {
        mapSettingSeen = 1
        external = ($0 !~ /^smtp_sasl_password_maps =[[:space:]]*$/)
        next
    }
    section == "@@values" && /^[a-zA-Z0-9_]+ =/ {
        value = substr($0, length($1) + 3)
        sub(/^[[:space:]]+/, "", value)
        sub(/[[:space:]]+$/, "", value)
        values[$1] = value
    }
    section == "@@explicit" {
        if ($0 ~ /^smtp_sasl_(security_options|tls_security_options|tls_verified_security_options|mechanism_filter)$/)
            policy = 1
        else if ($0 ~ /^smtp_sasl_/ && $0 !~ /^smtp_sasl_(auth_enable|type|password_maps|path)$/)
            advanced = 1
    }
    section == "@@overrides" && $0 ~ /\/(smtp_sasl_|smtp_sender_dependent_authentication$|cyrus_sasl_config_path$)/ {
        advanced = 1
    }
    section == "@@mechanisms" {
        if (mechanismList && /^[[:space:]]+[[:alnum:]_-]+([[:space:]]+[[:alnum:]_-]+)*[[:space:]]*$/)
            mechanisms = ($0 ~ /(^|[[:space:]])(PLAIN|LOGIN)([[:space:]]|$)/) ? "available" : "unavailable"
        else if ($0 == "No client side SASL mechanisms matching your criteria found")
            mechanisms = "unavailable"
        mechanismList = ($0 == "Available SASL (client side) mechanisms matching your criteria are:")
    }
    function standard(value, reference) {
        gsub(/[[:space:],]+/, " ", value)
        return value == "noplaintext noanonymous" || value == "noanonymous noplaintext" ||
            (reference != "" && value == reference)
    }
    END {
        if (section != "@@complete" || !mapSettingSeen || !("default_database_type" in values) ||
            !("smtp_sasl_auth_enable" in values) || !("smtp_sender_dependent_authentication" in values))
            exit 1

        backend = values["default_database_type"]
        if (!(backend in backends))
            backend = ("lmdb" in backends) ? "lmdb" : ("hash" in backends) ? "hash" : "none"

        filter = tolower(values["smtp_sasl_mechanism_filter"])
        gsub(/[[:space:],]+/, " ", filter)
        if (external)
            configuration = "external"
        else if (advanced || tolower(values["smtp_sasl_auth_enable"]) != "no" ||
                 tolower(values["smtp_sender_dependent_authentication"]) != "no" ||
                 values["cyrus_sasl_config_path"] != "" || values["smtp_sasl_path"] != "" ||
                 values["smtp_sasl_type"] != "cyrus" ||
                 !standard(values["smtp_sasl_security_options"], "") ||
                 !standard(values["smtp_sasl_tls_security_options"], "$smtp_sasl_security_options") ||
                 (!standard(values["smtp_sasl_tls_verified_security_options"], "$smtp_sasl_tls_security_options") &&
                  values["smtp_sasl_tls_verified_security_options"] != "noanonymous") ||
                 (filter != "" && filter != "plain login" && filter != "login plain"))
            configuration = "unsupported"
        else
            configuration = policy ? "supported" : "unconfigured"

        print configuration, backend, (cyrus ? "cyrus" : "none"), (mechanisms ? mechanisms : "unverified")
    }
'
`;

export interface SmtpAuthentication {
    configuration: "unconfigured" | "supported" | "external" | "unsupported";
    backend: "hash" | "lmdb" | "none";
    sasl: "cyrus" | "none";
    mechanisms: "available" | "unavailable" | "unverified";
}

export function readSmtpAuthentication(directory: string) {
    const process = cockpit.script(authenticationProbe, [directory], {
        superuser: "require",
        environ: ["LC_ALL=C"],
        err: "ignore",
    });
    return {
        result: Promise.resolve(process).then((output): SmtpAuthentication => {
            const [configuration, backend, sasl, mechanisms, extra] = output.trim().split(" ");
            if (extra !== undefined ||
                (configuration !== "unconfigured" && configuration !== "supported" && configuration !== "external" && configuration !== "unsupported") ||
                (backend !== "hash" && backend !== "lmdb" && backend !== "none") ||
                (sasl !== "cyrus" && sasl !== "none") ||
                (mechanisms !== "available" && mechanisms !== "unavailable" && mechanisms !== "unverified"))
                throw new Error("Invalid Postfix authentication status");
            return { configuration, backend, sasl, mechanisms };
        }),
        cancel: () => {
            if (process.state() === "pending")
                process.close("cancelled");
        },
    };
}
