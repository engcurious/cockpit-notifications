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
runInNewContext(code, { exports: configuration, require: () => ({}), TextEncoder });
const { parseConfiguration, validateRecipient } = configuration;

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
