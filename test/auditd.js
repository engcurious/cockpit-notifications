// SPDX-License-Identifier: LGPL-2.1-or-later
// Run with node_modules/.bin/qunit test/auditd.js

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import QUnit from 'qunit';
import ts from 'typescript';

// Load the actual TypeScript module without starting a Cockpit session.
const source = readFileSync(new URL('../src/services/auditd/configuration.ts', import.meta.url), 'utf8');
const code = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
const configuration = {};
const cockpit = { gettext: text => text };
const superuser = { allowed: true };
const modules = {
    cockpit: { __esModule: true, default: cockpit },
    superuser: { superuser },
    "cockpit/fsinfo": {},
};
runInNewContext(code, { exports: configuration, require: id => modules[id], TextEncoder });
const { parseConfiguration, validateRecipient, prepareConfiguration, saveConfiguration } = configuration;

QUnit.test("auditd directives and operational actions", assert => {
    const config = parseConfiguration(
        "  # space_left_action = EMAIL\n\n  SPACE_LEFT_ACTION  =  SysLog   \n" +
        "action_mail_acct = Admin+Audit@example.com\nspace_left = 75\n" +
        "admin_space_left = 10%\nadmin_space_left_action = HALT\n");
    assert.strictEqual(config.action, "syslog");
    assert.strictEqual(config.recipient, "Admin+Audit@example.com");
    assert.strictEqual(config.threshold, "75");
    assert.strictEqual(config.emergencyThreshold, "10%");
    assert.strictEqual(config.emergencyAction, "halt");
    for (const action of ["EMAIL", "IGNORE", "ROTATE", "SUSPEND", "SINGLE"])
        assert.strictEqual(parseConfiguration(`space_left_action = ${action}\n`).action, action.toLowerCase());
    assert.strictEqual(parseConfiguration("space_left_action = EXEC /usr/bin/notify\n").action, "exec");
});

QUnit.test("malformed and skipped directives do not invalidate independent fields", assert => {
    const valid = "space_left_action = EMAIL";
    for (const line of [
        "space_left_action=EMAIL\n", "space_left_action =EMAIL\n", "space_left_action= EMAIL\n",
        "space_left_action\t=\tEMAIL\n", "space_left_action = INVALID\n", "space_left_action = HALT\n",
        "space_left_action =\n", "space_left_action = EMAIL extra\n",
        "space_left_action = EXEC /bin/test arg\n", valid, valid.padEnd(511) + "\n",
        valid + "\nSPACE_LEFT_ACTION = SYSLOG\n", valid + "\nspace_left_action=SYSLOG\n",
    ]) {
        const config = parseConfiguration("admin_space_left_action = SUSPEND\n" + line);
        assert.strictEqual(config.action, undefined, line);
        assert.strictEqual(config.emergencyAction, "suspend");
    }
    assert.strictEqual(parseConfiguration(valid.padEnd(510) + "\n").action, "email");
    assert.strictEqual(parseConfiguration("space_left_action = EXEC /" + "ö".repeat(250) + "\n").action, undefined);
    assert.strictEqual(parseConfiguration("action_mail_acct = root\naction_mail_acct = root\n").recipient, undefined);
    assert.strictEqual(parseConfiguration("action_mail_acct = root").recipient, undefined);
});

QUnit.test("recipient syntax and injection protection", assert => {
    for (const value of ["root", "admin", "alerts@example.com", "Admin+Audit@example.com", "ops_team-1"])
        assert.strictEqual(validateRecipient(value, 491), "valid", value);
    assert.strictEqual(validateRecipient("", 491), "empty");
    for (const value of ["-root", "a", "two words", "a,b", "a@b", "a@@b.com", "a@-b.com", "a..b", "a=b",
        "root\t", "root\r", "root\n", "root\0", "root\nspace_left_action = EMAIL"])
        assert.strictEqual(validateRecipient(value, 491), "invalid", value);
});

QUnit.test("recipient limit accounts for the exact directive spacing", assert => {
    for (const [prefix, suffix] of [["action_mail_acct = ", ""], ["   action_mail_acct   =  ", "  "]]) {
        const { recipientLimit } = parseConfiguration(prefix + "root" + suffix + "\n");
        assert.strictEqual(recipientLimit, 510 - prefix.length - suffix.length);
        for (const size of [recipientLimit - 1, recipientLimit, recipientLimit + 1]) {
            const value = "a".repeat(size);
            const config = parseConfiguration(prefix + value + suffix + "\n");
            assert.strictEqual(config.recipient, size > recipientLimit ? undefined : value);
            assert.strictEqual(validateRecipient(value, recipientLimit), size > recipientLimit ? "tooLong" : "valid");
        }
    }
});

const sample = "# space_left_action = IGNORE\r\n\nspace_left = 75\n  SPACE_LEFT_ACTION   =  SysLog   \n" +
    "action_mail_acct  =    root  \nverify_email = yes\nadmin_space_left = 50\n" +
    "admin_space_left_action = EMAIL\ndisk_full_action = ROTATE\ndisk_error_action = SUSPEND\n# end";

QUnit.test("only explicitly edited values change", assert => {
    const enabled = sample.replace("SysLog", "EMAIL");
    const recipient = "admin@example.com";
    assert.strictEqual(prepareConfiguration(sample, parseConfiguration(sample)), sample);
    assert.strictEqual(prepareConfiguration(sample, { action: "email", recipient: "root" }), enabled);
    assert.strictEqual(prepareConfiguration(enabled, { action: "syslog", recipient: "root" }), sample.replace("SysLog", "SYSLOG"));
    assert.strictEqual(prepareConfiguration(sample, { action: "syslog", recipient }), sample.replace("root", recipient));
    assert.strictEqual(prepareConfiguration(sample, { action: "email", recipient }), enabled.replace("root", recipient));
    const protectedAction = sample.replace("SysLog", "EXEC /bin/notify") + "\n";
    assert.strictEqual(prepareConfiguration(protectedAction, { action: "exec", recipient }), protectedAction.replace("root", recipient));
});

QUnit.test("refuse unsupported transitions, ambiguous targets and invalid recipients", assert => {
    for (const action of ["IGNORE", "ROTATE", "EXEC /bin/test", "SUSPEND", "SINGLE", "HALT", "bad", "SYSLOG extra", ""]) {
        for (const target of ["email", "syslog"])
            assert.strictEqual(prepareConfiguration(sample.replace("SysLog", action), { action: target, recipient: "root" }), undefined);
    }
    for (const text of ["action_mail_acct = root\n", "space_left_action = SYSLOG\n" + sample,
        sample.replace("SysLog", "SYSLOG\0"), sample.replace("   =  SysLog", "=SysLog"),
        sample + "\nspace_left_action = SYSLOG", "space_left_action = SYSLOG\r\n" + sample,
        "\tspace_left_action = SYSLOG\n" + sample])
        assert.strictEqual(prepareConfiguration(text, { action: "email", recipient: "root" }), undefined);
    const long = "space_left_action = EMAIL".padEnd(510) + "\naction_mail_acct = root\n";
    assert.strictEqual(prepareConfiguration(long, { action: "syslog", recipient: "root" }), undefined);
    for (const text of ["space_left_action = SYSLOG\n", "action_mail_acct = root\n" + sample, sample.replace("root", "-bad")]) {
        assert.strictEqual(prepareConfiguration(text, { action: "email", recipient: undefined }), undefined);
        assert.strictEqual(prepareConfiguration(text, { action: "syslog", recipient: "admin" }), undefined);
    }
    for (const recipient of ["", "-root", "root\nverify_email = no", "admin@host", "a".repeat(510), undefined])
        assert.strictEqual(prepareConfiguration(sample, { action: "email", recipient }), undefined);
});

function mockFile(assert) {
    const path = "/etc/audit/auditd.conf";
    const disk = {
        info: { type: "reg", tag: "old", mode: 0o640, uid: 0, gid: 0 },
        bytes: new TextEncoder().encode(sample),
        context: "1234\n",
        writes: 0,
        closed: 0,
    };
    modules["cockpit/fsinfo"].fsinfo = async (name, attrs, options) => {
        assert.strictEqual(name, path);
        assert.false(options.follow);
        assert.strictEqual(options.superuser, "require");
        return disk.info;
    };
    cockpit.spawn = async (args, options) => {
        assert.deepEqual(args.slice(0, 3), ["/usr/bin/python3", "-IB", "-c"]);
        assert.strictEqual(args[4], path);
        assert.strictEqual(options.superuser, "require");
        assert.notOk(/reload|restart|systemctl|auditctl/.test(args[3]), "metadata inspection only");
        return disk.context;
    };
    cockpit.file = (name, options) => {
        assert.strictEqual(name, path);
        assert.strictEqual(options.superuser, "require");
        assert.true(options.binary);
        return {
            read: async () => disk.bytes,
            replace: async (bytes, tag) => {
                disk.writes++;
                assert.strictEqual(tag, disk.info.tag);
                if (disk.problem)
                    throw Object.assign(new Error(), { problem: disk.problem });
                disk.bytes = bytes;
                disk.info.tag = "new";
                disk.afterWrite?.();
                return "new";
            },
            close: () => disk.closed++,
        };
    };
    return disk;
}

QUnit.test("privileged, tagged writes require an unchanged, verifiable original", async assert => {
    const draft = { original: parseConfiguration(sample, "old"), action: "email", recipient: "root" };
    const disk = mockFile(assert);
    superuser.allowed = false;
    assert.strictEqual(await saveConfiguration(draft), "denied");
    superuser.allowed = true;
    for (const tag of [null, "", " ", "-", "bad tag"])
        assert.strictEqual(await saveConfiguration({ ...draft, original: parseConfiguration(sample, tag) }), "invalid");
    assert.strictEqual(await saveConfiguration({ ...draft, action: "syslog" }), "invalid");
    disk.info.type = "lnk";
    assert.strictEqual(await saveConfiguration(draft), "unsafe");
    disk.info.type = "reg";
    disk.context = "";
    assert.strictEqual(await saveConfiguration(draft), "unsafe");
    disk.context = "none\n";
    disk.info.tag = "external";
    assert.strictEqual(await saveConfiguration(draft), "conflict");
    disk.info.tag = "old";
    disk.bytes[0] = 0xff;
    assert.strictEqual(await saveConfiguration(draft), "unsafe");
    assert.strictEqual(disk.writes, 0);
    assert.strictEqual(disk.closed, 4);
});

QUnit.test("replacement errors never retry or discard the original", async assert => {
    const original = parseConfiguration(sample, "old");
    for (const [problem, result] of Object.entries({
        "change-conflict": "conflict",
        "access-denied": "denied",
        "not-found": "missing",
        "internal-error": "failed",
        disconnected: "unverified",
    })) {
        const disk = mockFile(assert);
        disk.problem = problem;
        assert.strictEqual(await saveConfiguration({ original, action: "email", recipient: "root" }), result);
        assert.strictEqual(disk.writes, 1);
        assert.strictEqual(disk.closed, 1);
        assert.strictEqual(original.tag, "old");
        assert.strictEqual(original.text, sample);
    }
});

QUnit.test("verify saved bytes, ownership, mode, context and new tag", async assert => {
    for (const key of ["uid", "gid", "mode", "tag", "context", "bytes", "success"]) {
        const disk = mockFile(assert);
        disk.afterWrite = () => {
            if (key === "bytes")
                disk.bytes[0] = 0;
            else if (key === "context")
                disk.context = "abcd\n";
            else if (key !== "success")
                disk.info[key] = 1;
        };
        const result = await saveConfiguration({ original: parseConfiguration(sample, "old"), action: "email", recipient: "admin" });
        if (key === "success") {
            assert.strictEqual(result.tag, "new");
            assert.strictEqual(result.text, sample.replace("SysLog", "EMAIL").replace("root", "admin"));
        } else {
            assert.strictEqual(result, "unverified", key);
        }
        assert.strictEqual(disk.writes, 1);
        assert.strictEqual(disk.closed, 1);
    }
});

QUnit.test("settings retain failed edits and accept the save's own watcher event", async assert => {
    // Exercise the form callbacks with in-memory state and a simulated watcher.
    const disk = mockFile(assert);
    const settings = {};
    const state = [];
    let index, notify, fields, save, alert;
    const react = {
        useRef: () => ({}),
        useEffect: effect => effect(),
        useState(initial) {
            const i = index++;
            return [state[i] ?? initial, value => { state[i] = typeof value === "function" ? value(state[i]) : value }];
        },
        createElement(type, props) {
            if (props?.edit)
                fields = props;
            if (props?.variant === "primary")
                save = props;
            if (props?.title)
                alert = props;
        },
    };
    const imports = {
        ...modules,
        react: { ...react, __esModule: true, default: react },
        hooks: { useEvent() {} },
        "./configuration.js": { ...configuration, watchConfiguration: update => { notify = update } },
    };
    const source = readFileSync(new URL('../src/services/auditd/settings.tsx', import.meta.url), 'utf8');
    const code = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React });
    runInNewContext(code, { exports: settings, require: id => imports[id] ?? {} });
    function render() {
        index = 0;
        alert = undefined;
        settings.AuditdSettings();
    }
    render();
    notify(parseConfiguration(sample, "old"));
    render();
    assert.true(save.isDisabled);
    fields.edit("email", "admin");
    render();
    assert.false(save.isDisabled);
    disk.problem = "internal-error";
    await Promise.all([save.onClick(), save.onClick()]);
    assert.strictEqual(disk.writes, 1, "duplicate submission blocked");
    render();
    assert.strictEqual(fields.draft.recipient, "admin");
    assert.strictEqual(fields.draft.original.tag, "old");
    assert.strictEqual(alert.variant, "warning");

    disk.problem = undefined;
    disk.afterWrite = () => {
        notify(parseConfiguration(new TextDecoder().decode(disk.bytes), disk.info.tag));
        render();
        assert.true(save.isLoading);
        assert.true(save.isDisabled);
        assert.notOk(alert);
    };
    await save.onClick();
    render();
    assert.strictEqual(fields.draft, undefined);
    assert.strictEqual(fields.config.tag, "new");
    assert.strictEqual(fields.config.recipient, "admin");
    assert.true(save.isDisabled);
    assert.strictEqual(alert.title, "Configuration saved. Reload auditd to apply the changes.");
    fields.edit("syslog", "admin");
    notify(parseConfiguration(sample, "external"));
    render();
    assert.true(save.isDisabled);
    assert.strictEqual(alert.title, "Configuration changed");
});
