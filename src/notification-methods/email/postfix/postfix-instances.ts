/* SPDX-License-Identifier: LGPL-2.1-or-later */

import cockpit from 'cockpit';
import { fsinfo } from 'cockpit/fsinfo';

const _ = cockpit.gettext;
const postmulti = "/usr/sbin/postmulti";
const postconf = "/usr/sbin/postconf";
const readOptions = { environ: ["LC_ALL=C"], err: "ignore" } satisfies cockpit.SpawnOptions;
const privileged = { superuser: "require" } as const;
const directoryKeys = ["config_directory", "queue_directory", "data_directory"] as const;
const readinessKeys = ["multi_instance_wrapper", "multi_instance_enable", "multi_instance_directories"] as const;
export const instancePrefix = "postfix-";

function parseInstances(output: string) {
    const instances = output.trimEnd().split("\n")
            .map(line => {
                // The configuration directory is the last column and can contain spaces.
                const match = /^(\S+)\s+\S+\s+([yn])\s+(\/.*)$/.exec(line);
                if (!match)
                    throw new Error("Unexpected Postfix instance listing");
                return { name: match[1], enabled: match[2] === "y", directory: match[3] };
            });
    if (new Set(instances.map(instance => instance.directory)).size !== instances.length)
        throw new Error("Duplicate Postfix configuration directories");
    // postmulti lists instances in startup order, primary first.
    return { instances, primary: instances[0].directory };
}

export type InstanceList = ReturnType<typeof parseInstances>;

export function discoverInstances(requireAdmin = false) {
    const listing = cockpit.spawn([postmulti, "-l", "-a"], requireAdmin ? { ...readOptions, ...privileged } : readOptions);
    return {
        result: Promise.resolve(listing).then(parseInstances),
        cancel: () => {
            if (listing.state() === "pending")
                listing.close("cancelled");
        },
    };
}

async function readParameters<T extends string>(directory: string, keys: readonly T[], requireAdmin = true) {
    const output = await cockpit.spawn([postconf, "-x", "-c", directory, ...keys], requireAdmin ? { ...readOptions, ...privileged } : readOptions);
    const lines = output.split("\n");
    return (key: T) => {
        const prefix = `${key} =`;
        const line = lines.find(line => line.startsWith(prefix));
        if (line === undefined)
            throw new Error(_("Postfix did not report all required settings."));
        return line.slice(prefix.length).trim();
    };
}

export async function readSingleInstanceEnabled(primary: string) {
    // postmulti reports a lone primary as enabled regardless of its settings.
    try {
        const get = await readParameters(primary, ["multi_instance_wrapper", "multi_instance_enable"], false);
        const enabled = get("multi_instance_enable").toLowerCase();
        if (enabled === "yes" || enabled === "no")
            return enabled === "yes" && !!get("multi_instance_wrapper");
    } catch {
        // Avoid logging diagnostics that could include configuration values.
    }
    console.warn("Unable to determine Postfix multi-instance enablement:", primary);
    return null;
}

export type RuntimeStatus = "running" | "stopped" | "restricted" | "unknown";

export function readInstanceRuntime(directory: string): Promise<RuntimeStatus> {
    return cockpit.spawn(["/usr/sbin/postfix", "-c", directory, "status"], { ...readOptions, ...privileged, err: "out" })
            .then<RuntimeStatus, RuntimeStatus>(output => {
                if (/(?:^|: )the Postfix mail system is running: PID: [0-9]+\s*$/m.test(output))
                    return "running";
                console.warn("Unrecognized Postfix runtime status:", directory);
                return "unknown";
            }, (error, output?: string) => {
                if (isProcessError(error, "problem", "access-denied") ||
                    (isProcessError(error, "exit_status", 1) && /: the postfix command is reserved for the superuser\s*$/m.test(output ?? "")))
                    return "restricted";
                if (isProcessError(error, "exit_status", 1) && /(?:^|: )the Postfix mail system is not running\s*$/m.test(output ?? ""))
                    return "stopped";
                console.warn("Unable to determine Postfix runtime status:", directory);
                return "unknown";
            });
}

function splitDirectories(value: string) {
    return value.split(/[\s,]+/).filter(Boolean);
}

function readiness(get: (key: typeof readinessKeys[number]) => string) {
    const wrapper = get("multi_instance_wrapper");
    const enable = get("multi_instance_enable");
    if (wrapper && enable === "yes")
        return "ready";
    if (!wrapper && enable === "no" && !splitDirectories(get("multi_instance_directories")).length)
        return "initialize";
    return "blocked";
}

export const blockedReason = () => _("The primary has an existing or inconsistent multi-instance configuration. Review it outside this dialog.");

export async function readCreationReadiness(primary: string) {
    return readiness(await readParameters(primary, readinessKeys));
}

export function validateInstanceSuffix(suffix: string) {
    if (!suffix)
        return _("Enter an instance name.");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(suffix))
        return _("Use lowercase letters, digits, or hyphens, starting with a letter or digit.");
    return undefined;
}

function parentDirectory(path: string) {
    const trimmed = path.replace(/\/+$/, "");
    return trimmed.slice(0, trimmed.lastIndexOf("/")).replace(/\/+$/, "") || "/";
}

function joinDirectory(parent: string, name: string) {
    return `${parent === "/" ? "" : parent}/${name}`;
}

export async function resolvePaths(paths: string[], mode: "-e" | "-m") {
    const output = await cockpit.spawn(["realpath", mode, "-z", "--", ...paths], { ...privileged, binary: true });
    const resolved = new TextDecoder("utf-8", { fatal: true }).decode(output)
            .split("\0");
    if (resolved.pop() !== "" || resolved.length !== paths.length || resolved.some(path => !path.startsWith("/")))
        throw new Error(_("Unable to resolve the Postfix directory paths."));
    return resolved;
}

class InstanceConflict extends Error {}

async function ensureUnused(directory: string) {
    try {
        await fsinfo(directory, ["type"], { ...privileged, follow: false });
    } catch (error) {
        if (error && typeof error === "object" && "errno" in error && error.errno === "ENOENT")
            return;
        throw new Error(cockpit.format(_("Unable to inspect $0."), directory));
    }
    throw new InstanceConflict(cockpit.format(_("The path $0 already exists."), directory));
}

function overlaps(first: string, second: string) {
    return first === second || first.startsWith(second === "/" ? "/" : `${second}/`) ||
        second.startsWith(first === "/" ? "/" : `${first}/`);
}

async function checkPaths(list: InstanceList, primary: string[], reserved: string[], name: string) {
    // postmulti replaces the last configured component, not the last component of its symlink target.
    // Its stock creation helper uses shell word splitting, and its registration list also splits on commas.
    if (primary.some(path => !/^\/[a-zA-Z0-9_./-]+$/.test(path) || !path.split("/").some(Boolean) ||
        path.split("/").some(part => part === "." || part === "..")))
        throw new Error(_("The primary uses directory paths that cannot be used for automatic instance creation."));
    const parents = primary.map(parentDirectory);
    const paths = parents.map(parent => joinDirectory(parent, name));
    const resolved = (await resolvePaths(parents, "-e")).map(parent => joinDirectory(parent, name));
    const secondary = await Promise.all(list.instances.slice(1).map(async instance => {
        const get = await readParameters(instance.directory, directoryKeys);
        return directoryKeys.map(get);
    }));
    const inUse = await resolvePaths([...primary, ...secondary.flat(), ...reserved], "-m");
    for (const [index, path] of resolved.entries()) {
        if (inUse.some(other => overlaps(path, other)) ||
            resolved.slice(0, index).some(other => overlaps(path, other)))
            throw new InstanceConflict(cockpit.format(_("The path $0 overlaps another Postfix directory."), paths[index]));
    }
    await Promise.all(paths.map(ensureUnused));
    return { paths, resolved };
}

export function isProcessError(error: unknown, key: "problem" | "exit_status", value: string | number) {
    if (!error || typeof error !== "object")
        return false;
    return key === "problem"
        ? "problem" in error && error.problem === value
        : "exit_status" in error && error.exit_status === value;
}

function errorDetail(error: unknown) {
    if (error instanceof Error)
        return error.message;
    if (isProcessError(error, "problem", "access-denied"))
        return _("Administrative access is required.");
    // Native diagnostics go to the journal and can include existing configuration values.
    return _("See the system journal for details.");
}

export async function selinuxEnabled() {
    try {
        await cockpit.spawn(["selinuxenabled"], privileged);
        return true;
    } catch (error) {
        if (isProcessError(error, "exit_status", 1))
            return false;
        if (!isProcessError(error, "problem", "not-found"))
            throw error;
    }
    const kernel = await cockpit.spawn(["cat", "/proc/filesystems", "/proc/self/mountinfo"], privileged);
    if (kernel.includes(" - selinuxfs "))
        return true;
    if (/^nodev\s+selinuxfs$/m.test(kernel))
        throw new Error(_("Unable to determine whether SELinux is enabled."));
    return false;
}

async function verifyDirectories(paths: string[], resolved: string[]) {
    const get = await readParameters(paths[0], directoryKeys);
    const actual = directoryKeys.map(get);
    if (actual.some((path, index) => path !== paths[index]))
        throw new Error(_("Postfix reported different directories than expected."));
    const directories = await Promise.all(paths.map(path => fsinfo(path, ["type"], { ...privileged, follow: false })));
    if (directories.some(info => info.type !== "dir") ||
        (await resolvePaths(paths, "-e")).some((path, index) => path !== resolved[index]))
        throw new Error(_("The new Postfix directory paths could not be verified."));
}

async function labelDirectories(paths: string[]) {
    if (await selinuxEnabled()) {
        try {
            await cockpit.spawn(["restorecon", "-R", "-x", ...paths], privileged);
        } catch (error) {
            if (isProcessError(error, "problem", "not-found"))
                throw new Error(_("The restorecon command is not available."));
            throw error;
        }
    }
}

type Outcome =
    | { kind: "consent" }
    | { kind: "conflict"; message: string }
    | { kind: "error"; title: string; detail: string; mayHaveChanged: boolean }
    | { kind: "created"; name: string; directory: string; labelingError?: string };

export interface CreationResult {
    outcome: Outcome;
    list: InstanceList | null;
}

async function runCreation(suffix: string, allowInitialization: boolean, primary: string): Promise<CreationResult> {
    const name = instancePrefix + suffix;
    let phase: "preflight" | "initialize" | "create" | "verify" = "preflight";
    let initialized = false;
    let plannedPaths: string[] = [];
    async function run(): Promise<Outcome> {
        try {
            const invalid = validateInstanceSuffix(suffix);
            if (invalid)
                return { kind: "conflict", message: invalid };
            const list = await discoverInstances(true).result;
            if (list.primary !== primary)
                throw new Error(_("The primary Postfix instance changed. Reopen the dialog to try again."));
            const get = await readParameters(primary, [...readinessKeys, ...directoryKeys, "alternate_config_directories"]);
            const state = readiness(get);
            if (state === "blocked")
                throw new Error(blockedReason());
            if (state === "initialize" && !allowInitialization)
                return { kind: "consent" };
            if (list.instances.some(instance => instance.name === name))
                return { kind: "conflict", message: _("This instance name already exists.") };
            const { paths, resolved } = await checkPaths(list, directoryKeys.map(get),
                                                         splitDirectories(get("alternate_config_directories")), name);
            plannedPaths = paths;
            if (state === "initialize") {
                phase = "initialize";
                await cockpit.spawn([postmulti, "-e", "init"], privileged);
                initialized = true;
            }
            phase = "create";
            await cockpit.spawn([postmulti, "-I", name, "-e", "create"], privileged);
            phase = "verify";
            await verifyDirectories(paths, resolved);
            let labelingError: string | undefined;
            try {
                await labelDirectories(paths);
            } catch (error) {
                labelingError = errorDetail(error);
            }
            return { kind: "created", name, directory: paths[0], ...(labelingError !== undefined && { labelingError }) };
        } catch (error) {
            if (error instanceof InstanceConflict)
                return { kind: "conflict", message: error.message };
            const title = phase === "initialize"
                ? _("Unable to initialize Postfix multi-instance support")
                : phase === "verify" ? _("Unable to confirm Postfix instance creation") : _("Unable to create Postfix instance");
            let detail = errorDetail(error);
            if (initialized)
                detail += " " + _("Multi-instance support was initialized and remains enabled.");
            if (phase !== "preflight")
                detail += " " + cockpit.format(_("Postfix may have left changes. Review the instance list and these directories before trying again: $0."),
                                               plannedPaths.join(", "));
            return { kind: "error", title, detail, mayHaveChanged: phase !== "preflight" };
        }
    }

    const outcome = await run();
    let list: InstanceList | null = null;
    try {
        list = await discoverInstances().result;
    } catch (error) {
        console.warn("Unable to refresh Postfix instances:", error);
    }
    if (outcome.kind === "created" && !list?.instances.some(instance =>
        instance.name === outcome.name && instance.directory === outcome.directory && !instance.enabled)) {
        return {
            list,
            outcome: {
                kind: "error",
                title: _("Unable to confirm Postfix instance creation"),
                detail: _("Postfix finished creating the instance, but its registration as a disabled instance could not be verified."),
                mayHaveChanged: true,
            }
        };
    }
    return { list, outcome };
}

// Keep the write and its refresh in flight even if navigation unmounts the list or dialog.
let pendingCreation: Promise<CreationResult> | null = null;

export function getPendingCreation() {
    return pendingCreation;
}

export function createInstance(suffix: string, allowInitialization: boolean, primary: string) {
    pendingCreation ??= runCreation(suffix, allowInitialization, primary).finally(() => { pendingCreation = null });
    return pendingCreation;
}
