/* SPDX-License-Identifier: LGPL-2.1-or-later */

import cockpit from 'cockpit';

import { isProcessError, selinuxEnabled } from './postfix-instances.js';
import { validateRelay } from './smtp-settings.js';

const _ = cockpit.gettext;
const privileged = { superuser: "require", environ: ["LC_ALL=C"], err: "ignore" } satisfies cockpit.SpawnOptions;

// Keep postconf values and diagnostics on the host: inline and static maps can contain credentials.
const nativeAuthentication = String.raw`
set +x
set -eu
exec 2>/dev/null
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
unset MAIL_VERBOSE SASL_PATH SASL_CONF_PATH

probe_authentication() (
postconf=/usr/sbin/postconf
sasl=$("$postconf" -c "$1" -A)
mechanisms=
if [ "$#" -eq 1 ]; then
    case "$sasl" in
        *cyrus*)
            if command -v saslpluginviewer >/dev/null; then
                mechanisms=$(saslpluginviewer -c -e ssf=128) || mechanisms=
            elif command -v pluginviewer >/dev/null; then
                mechanisms=$(pluginviewer -c -e ssf=128) || mechanisms=
            fi
            ;;
    esac
fi

{
    printf '@@sasl\n%s\n@@maps\n' "$sasl"
    "$postconf" -c "$1" -m || exit 1
    printf '@@values\n'
    "$postconf" -c "$1" -x default_database_type || exit 1
    "$postconf" -c "$1" cyrus_sasl_config_path \
        smtp_sasl_auth_enable smtp_sasl_type smtp_sasl_password_maps smtp_sender_dependent_authentication \
        smtp_sasl_path smtp_sasl_security_options smtp_sasl_tls_security_options \
        smtp_sasl_tls_verified_security_options smtp_sasl_mechanism_filter debug_peer_list smtp_tls_loglevel || exit 1
    printf '@@explicit\n'
    "$postconf" -c "$1" -n -H 2>&1 || exit 1
    printf '@@overrides\n'
    "$postconf" -c "$1" -P -H || exit 1
    printf '@@commands\n'
    "$postconf" -c "$1" -F '*/*/command' || exit 1
    printf '@@mechanisms\n%s\n@@complete\n' "$mechanisms"
} | awk '
    /^@@(sasl|maps|values|explicit|overrides|commands|mechanisms|complete)$/ { section = $0; next }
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
        else if (($0 ~ /^smtp_sasl_/ && $0 !~ /^smtp_sasl_(auth_enable|type|password_maps|path)$/) ||
                 $0 == "smtp_tls_loglevel_maps" ||
                 $0 ~ /overriding earlier entry: (smtp_sasl_|smtp_sender_dependent_authentication|cyrus_sasl_config_path)/)
            advanced = 1
    }
    section == "@@overrides" &&
        $0 ~ /\/(smtp_sasl_|smtp_sender_dependent_authentication$|cyrus_sasl_config_path$|debug_peer_(list|level)$|smtp_tls_loglevel(_maps)?$)/ {
        advanced = 1
    }
    section == "@@commands" &&
        (/^(smtp|relay)\/unix\/command =/ || /^[^ ]+ = ([^ ]*\/)?smtp([[:space:]]|$)/) &&
        $0 !~ /\/unix\/command = smtp([[:space:]]+-o[[:space:]]+syslog_name=[^[:space:]]+)?$/ {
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
        if (section != "@@complete" || !mapSettingSeen)
            exit 1
        count = split("default_database_type cyrus_sasl_config_path smtp_sasl_auth_enable smtp_sasl_type smtp_sender_dependent_authentication smtp_sasl_path smtp_sasl_security_options smtp_sasl_tls_security_options smtp_sasl_tls_verified_security_options smtp_sasl_mechanism_filter debug_peer_list smtp_tls_loglevel", required)
        for (i = 1; i <= count; i++)
            if (!(required[i] in values))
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
                 values["debug_peer_list"] != "" || values["smtp_tls_loglevel"] !~ /^[01]$/ ||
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
)
`;

export interface SmtpAuthentication {
    configuration: "unconfigured" | "supported" | "external" | "unsupported";
    backend: "hash" | "lmdb" | "none";
    sasl: "cyrus" | "none";
    mechanisms: "available" | "unavailable" | "unverified";
}

export function readSmtpAuthentication(directory: string) {
    const process = cockpit.script(`${nativeAuthentication}\nprobe_authentication "$1"`, [directory], privileged);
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

const stageCredentials = nativeAuthentication + String.raw`
umask 077
set -C
instance=$1
relay=$2
selinux=$3

clean_attributes() {
    attrs=$(getfattr --absolute-names -m - -- "$1") || return 1
    printf '%s\n' "$attrs" | awk 'NF && !/^# file: / && $0 != "security.selinux" { exit 1 }'
}

trusted_path() {
    [ ! -L "$1" ] || return 1
    details=$(stat -c '%a %u %g %h' -- "$1") || return 1
    set -- $details
    [ "$#" -eq 4 ] && [ "$2:$3" = 0:0 ] && [ "$((0$1 & 07022))" -eq 0 ]
}

private_dir() {
    [ ! -L "$1" ] && [ -d "$1" ] && [ "$(stat -c '%a %u %g' -- "$1")" = '700 0 0' ] && clean_attributes "$1"
}

private_file() {
    [ ! -L "$1" ] && [ -f "$1" ] && [ "$(stat -c '%a %u %g %h' -- "$1")" = '600 0 0 1' ] && clean_attributes "$1"
}

verify_label() {
    [ "$selinux" = no ] && return 0
    expected=$(matchpathcon -n "$1") && actual=$(stat -c '%C' -- "$1") || return 1
    case "$expected" in *:*:*:*) ;; *) return 1 ;; esac
    [ "$(printf '%s' "$actual" | cut -d : -f 2-)" = "$(printf '%s' "$expected" | cut -d : -f 2-)" ]
}

apply_labels() {
    [ "$selinux" = no ] && return 0
    restorecon -- "$@" || return 1
    for path do verify_label "$path" || return 1; done
}

[ "$instance" != / ] && [ "$(realpath -e -- "$instance")" = "$instance" ] || exit 20
ancestor=$instance
while [ "$ancestor" != / ]; do
    [ -d "$ancestor" ] && trusted_path "$ancestor" || exit 20
    ancestor=$(dirname -- "$ancestor") || exit 20
done
trusted_path / && clean_attributes "$instance" || exit 20
for path in "$instance/main.cf" "$instance/master.cf"; do
    [ -f "$path" ] && [ "$(stat -c '%h' -- "$path")" = 1 ] && trusted_path "$path" && clean_attributes "$path" || exit 20
done

status=$(probe_authentication "$instance" skip-viewer) || exit 21
case "$status" in
    "unconfigured "*|"supported "*) ;;
    *) exit 22 ;;
esac
case "$status" in
    *" hash cyrus "*) backend=hash; suffix=db ;;
    *" lmdb cyrus "*) backend=lmdb; suffix=lmdb ;;
    *) exit 23 ;;
esac

root=$instance/cockpit-smtp-credentials
if mkdir -- "$root"; then
    private_dir "$root" && apply_labels "$root" || exit 20
else
    private_dir "$root" && verify_label "$root" || exit 20
fi
generation=$(mktemp -d -- "$root/generation.XXXXXXXX") || exit 24
source=$generation/sasl_passwd
compiled=$source.$suffix
lookup=$generation/.lookup
complete=no
cleanup() {
    code=$?
    trap - EXIT HUP INT TERM PIPE
    if [ "$complete" = no ]; then
        # Berkeley DB can leave this file when postmap exits before closing the database.
        if [ "$backend" = hash ]; then
            rm -f -- "$generation/__db.sasl_passwd.db" || exit 25
        fi
        rm -f -- "$source" "$compiled" "$lookup" && rmdir -- "$generation" || exit 25
    fi
    exit "$code"
}
trap cleanup EXIT
trap 'exit 24' HUP INT TERM PIPE

private_dir "$generation" && apply_labels "$generation" || exit 24
# Validate the exact record before Postfix sees it; its parser can log malformed input.
awk -v relay="$relay" '
    NR == 1 {
        separator = index($0, ":")
        user = substr($0, 1, separator - 1)
        password = substr($0, separator + 1)
        valid = separator > 1 && user !~ /[^!-~]/ && length(user) <= 1024 &&
            length(password) > 0 && length(password) <= 1024 && password !~ /[^ -~]|^ | $/
        record = $0
    }
    END {
        if (NR != 1 || !valid || relay !~ /^\[[a-zA-Z0-9.-]+\](:[0-9]+)?$/) exit 1
        print relay, record
    }
' > "$source" || exit 26
private_file "$source" && apply_labels "$source" || exit 24

postmap() {
    env -i PATH="$PATH" LC_ALL=C /usr/sbin/postmap -c "$instance" "$@"
}
map=$backend:$source
postmap "$map" || exit 27
private_file "$compiled" && apply_labels "$compiled" || exit 24
postmap -q "$relay" "$map" > "$lookup" || exit 28
cut -d ' ' -f 2- -- "$source" | cmp -s - "$lookup" || exit 28
rm -- "$lookup" || exit 25
printf '%s\n' "$map"
complete=yes
`;

function tracingEnabled() {
    try {
        for (let frame: Window = window; ; frame = frame.parent) {
            const debug = frame.debugging;
            if (debug === "all" || debug?.includes("spawn") || debug?.includes("channel"))
                return true;
            if (frame === frame.parent)
                return false;
        }
    } catch {
        // An inaccessible enclosing shell cannot be checked for tracing.
        return true;
    }
}

function checkTracing() {
    if (tracingEnabled())
        throw new Error(_("Turn off Cockpit process and channel tracing before submitting SMTP credentials."));
}

export async function stageSmtpCredentials(directory: string, server: string, port: string, username: string, password: string) {
    const relayError = validateRelay(server, port, { encryption: "encrypt", verification: "secure" });
    if (relayError)
        throw new Error(relayError);
    if (!/^\/[a-zA-Z0-9_/+.-]+$/.test(directory) || /[^a-zA-Z0-9_/+.-]/.test(directory))
        throw new Error(_("Invalid Postfix configuration directory."));
    if (!username || username.length > 1024 || /[^!-~]|:/.test(username))
        throw new Error(_("Enter an SMTP username without spaces, colons, or non-printable ASCII characters."));
    if (!password || password.length > 1024 || /[^ -~]|^ | $/.test(password))
        throw new Error(_("Enter an SMTP password with printable ASCII characters and no leading or trailing spaces."));

    const messages = new Map([
        [20, _("The Postfix credential directory could not be verified.")],
        [21, _("Unable to check the Postfix authentication configuration.")],
        [22, _("The existing SMTP authentication configuration cannot be managed by this form.")],
        [23, _("No supported Postfix SASL client or password map backend is available.")],
        [24, _("Unable to create or verify the private Postfix credential files.")],
        [25, _("Unable to clean up the unpublished Postfix credential files.")],
        [26, _("The SMTP credential record could not be written.")],
        [27, _("Unable to generate the Postfix password map.")],
        [28, _("Unable to verify the generated Postfix password map.")],
    ]);
    const relay = port ? `${server}:${port}` : server;
    checkTracing();
    let selinux: boolean;
    try {
        selinux = await selinuxEnabled();
    } catch (error) {
        if (isProcessError(error, "problem", "access-denied"))
            throw new Error(_("Administrative access is required to stage SMTP credentials."));
        throw new Error(_("Unable to determine whether SELinux is enabled."));
    }
    checkTracing();
    try {
        const output = await cockpit.spawn([
            "/bin/sh", "-c", stageCredentials, "stage-smtp-credentials", directory, relay, selinux ? "yes" : "no",
        ], privileged).input(`${username}:${password}\n`);
        const [prefix, path, extra] = output.trim().split(":");
        const root = `${directory}/cockpit-smtp-credentials/`;
        if (extra !== undefined || (prefix !== "hash" && prefix !== "lmdb") ||
            !path?.startsWith(root) || !/^generation\.[a-zA-Z0-9]{8}\/sasl_passwd$/.test(path.slice(root.length)))
            throw new Error("Invalid Postfix credential staging result");
        return `${prefix}:${path}`;
    } catch (error) {
        if (isProcessError(error, "problem", "access-denied"))
            throw new Error(_("Administrative access is required to stage SMTP credentials."));
        for (const [status, message] of messages) {
            if (isProcessError(error, "exit_status", status))
                throw new Error(message);
        }
        throw new Error(_("Unable to stage Postfix SMTP credentials."));
    }
}
