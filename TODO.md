# TODO

## Functionality

### Email — Postfix

- Investigate systemd integration and instance activation separately. Native discovery and creation of disabled instances are implemented.
- Design custom SMTP CA support separately. Implement native SMTP credential management, service management, and test email delivery incrementally.

### Notification sources

- Verify how mdadm, smartd, and automatic updates can submit mail to a secondary instance without custom wrappers.

## Architecture and technical improvements

- Keep certificate trust validation separate from TLS policy selection. The form preserves existing `verify` and `secure` policies and does not modify CA settings.
- Reevaluate native JSON output (`postmulti -j`, `postconf -j`, Postfix 3.11+) once the minimum supported version is established. Retain text parsing until switching is justified.
- Reevaluate Cockpit shared hooks when they can be used without adding `dequal`; retain the lightweight React subscriptions for location and administrative access.
- Recheck upstream package-query limitations at the next Cockpit pin update: PackageKit non-success `Finished` without `ErrorCode`, mandatory `superuser: "try"`, and DNF5 scope `all` potentially loading repository metadata.
- Track upstream DNF5 installation error propagation. The app redetects installation status because the pinned backend may log failures without rejecting.

## Compatibility

- Establish a tested distribution and version matrix, including older Postfix and Cockpit/bridge versions; document minimum supported versions and update the current Cockpit 137 manifest requirement.
- Verify `/usr/sbin/postmulti`, `/usr/sbin/postconf`, and `/usr/sbin/postfix` on supported distributions. Fedora 45 paths are confirmed; Debian/Ubuntu package lists are not runtime verification. Verify native `status` diagnostics across Postfix releases and Cockpit bridges.
- Verify relay editing on the supported distribution matrix, including Postfix override output, the file metadata probes (`stat`, `getfattr`, `sha256sum`), and SELinux policy for temporary files. Where metadata cannot be verified, saving is disabled.
- Verify recognition of system CA bundle aliases and chroot CA directories on the distribution matrix. The trust probe does not test a running Postfix daemon's SELinux policy or a remote certificate chain.
- Verify the directory-only trust probe in Cockpit on older distributions. Disposable CLI tests covered Fedora OpenSSL 4.0.3, OpenSSL 3.0.20 (including default-store fallback), and OpenSSL 1.1.1w (without `-no-CAstore`).
- Verify SMTP authentication detection on older Cockpit/Postfix versions, on a native LMDB build, and with both names of the optional Cyrus plugin viewer. Its output is a local capability hint, not an SMTP authentication test.
- Verify native LMDB credential staging and file metadata on other distributions, including installations without SELinux. Test frame-level and shell-level tracing protection on older supported Cockpit versions.
- Verify create preflight against older Cockpit bridges (`fsinfo` with `follow: false`) and other distributions' `realpath` options and Postfix package prototypes.
- Verify scoped SELinux relabeling on other enabled and permissive systems, missing-tool and relabel failure handling, and policy for nonstandard paths. Correct labels alone do not establish that a secondary can run under enforcing SELinux.
- Recheck invalid percent escapes in deep links after updating Cockpit. Cockpit 374's shell can reject these before the app opens.
- Track Fedora Postfix queue-directory packaging issue [#2587704](https://bugzilla.redhat.com/show_bug.cgi?id=2587704) and verify data-directory creation on first service start on a disposable system.

## Testing

### Outstanding verification

- Run focused Postfix browser tests and the full Cockpit integration suite; resolve missing `aiohttp` and test VM images.
- Verify actual Postfix installation on RHEL, Debian, Ubuntu, and additional Fedora versions, covering both shared package-manager backends.
- Verify already-installed package detection through PackageKit on Debian/Ubuntu.
- Verify real cancellation where supported, transaction errors, and limited-access sessions on disposable systems.
- Repeat the installer flow after this refactor in an authenticated administrative session on a disposable system; the current refactor exercised it with a simulated privilege response and package daemon.
- Verify real unnamed instances and repeat named/disabled instance navigation and limited-access reads on other distributions.
- Verify runtime status on disposable systems with a running primary, a directly started disabled secondary, a stale PID file, and a broken queue. Verify the enabled column on a real single-instance host before and after multi-instance initialization.
- Verify first-time initialization end to end through Cockpit on a disposable uninitialized host under enforcing SELinux. The VM's live primary was not reset; first-time native creation was verified against a disposable configuration and the consent UI was exercised with simulated responses.
- Verify advanced relay routing, TLS policy maps, verified STARTTLS, implicit TLS, and legacy TLS settings. Per-service overrides remain out of scope.
- Before exposing SMTP credential staging in the form, implement conflict-checked publication and define recovery for unpublished generations left behind by an uncatchable interruption.
- Add automated SMTP save coverage for relay, encryption, certificate verification, trust checks, policy and default preservation, administrative access, out-of-band changes, native write failure, and unsuccessful read-back.
- Verify real empty, non-empty, and inaccessible residual configuration files, including older bridges' `fsinfo` support.
- Complete light and dark theme verification, including installer and warning/error states.
- Run these checks against the supported distribution/version matrix.

### Recorded verification results

- Fedora 45: native installer installed Postfix 3.11.7-1.fc45.x86_64 and resolved dependencies (including libdb); Email reopened with refreshed installation status. Configure was disabled at that milestone; service remained inactive and disabled.
- Fedora 45 / Cockpit 374: actual installed-package detection, primary SMTP settings, keyboard navigation, dialog focus, and light/dark SMTP smoke tests passed. Discovery uses one native listing command. Secondary instances, invalid listings, cancellation, stale results, TLS variants, and installation/permission/residual-file scenarios were exercised with simulated responses, not real transactions.
- Pre-refactor audit: `make` and `make codecheck` passed (optional mypy, ruff, and vulture checks skipped); automated browser tests were blocked by missing `aiohttp`. No Postfix configuration or service-state changes.
- Page refactor, Fedora 45 / Cockpit 374: verified light and dark rendering of all four pages, breadcrumbs and keyboard focus, browser history, direct links, refresh, unknown routes, and unavailable instances. Real limited-access reads displayed the installed primary and both registered disabled secondary instances.
- Live browser simulations covered installer cancellation, failure, successful refresh and history navigation, limited-access installation restrictions, residual-file fallback and errors, discovery and SMTP loading and errors, unnamed instances, stale reads, and unsupported TLS. No package transaction or Postfix, SELinux, or service-state change was made.
- Page-refactor build, code checks, application type check, and German catalog validation passed. The Cockpit browser suite still could not start without `aiohttp`.
- Create instance, Fedora 45 / Cockpit 374: created `postfix-notifications-modal-verify` through Cockpit on the initialized host. Verified disabled registration, refreshed discovery, details navigation, keyboard focus, invalid and duplicate names, and a clean scoped `restorecon` dry run. Existing secondary configuration files and the primary `master.cf` were unchanged; the primary `main.cf` gained only the registration. Postfix remained inactive and disabled.
- Disposable namespace, Fedora 45 / Postfix 3.11.7: first-time initialization and creation ran through the app's operation against native Postfix with no live configuration changes. Predicted paths matched native results for nonstandard queue/data layouts, trailing slashes, and symlinked parent and leaf paths. Verified that missing consent and an occupied dangling symlink prevented writes. SELinux was simulated as disabled in this isolated check.
- Live browser simulations verified one write despite repeated submission or navigation away and back, blocked Escape while writing, explicit first-time consent, cancellation before writes, a creation failure after initialization, and recovery from stale discovery.
- Instance status, Fedora 45 / Cockpit 374: the primary and four disabled secondaries matched native enablement and stopped status. Switching to limited access kept the enabled values and replaced runtime values with an access notice. Browser simulations covered running, errors and permission denial, lone-primary enablement, and status refresh after simulated creation. No Postfix configuration or service state changed.
- Relay save, Fedora 45 / Postfix 3.11.7: native writes on a disposable configuration preserved unrelated parameters, mode, owner, and SELinux label across inode replacement. Direct and MX destinations and clearing the relay read back correctly. A blocked temporary path produced a write failure without modifying `main.cf`. The peer fixture and live configurations were unchanged.
- Relay save, Cockpit 374: verified unchanged and invalid drafts and real limited access in the running app. Intercepted writes exercised valid submissions, pending state, external conflicts, write and read-back failures, clearing the relay, and an advanced service override. No live write was sent.
- Encryption save, Fedora 45 / Postfix 3.11.7: disposable native writes verified all four modes, a combined relay and encryption write, preservation of `verify` and `secure` in both directions, and relay-only writes without setting TLS defaults explicitly. Permissions, SELinux labeling, unrelated settings, and peer and live configurations were unchanged.
- Encryption save, Cockpit 374: intercepted writes verified all four modes, implicit TLS validation, changed-parameter-only writes, relay-only edits and clearing, unchanged defaults, and disabled downgrade choices for `verify` and `secure`. Simulations also covered advanced overrides, stale configuration, write failure, and read-back mismatch. No live write was sent.
- Certificate verification, Fedora 45 / Postfix 3.11.7: disposable native writes verified enabling `secure`, disabling to `encrypt`, preserving `verify` and `secure` on transport changes, and saving relay, transport, and verification together. CA settings, file metadata, and peer and live configurations were unchanged.
- Certificate verification, Cockpit 374: intercepted writes covered the checkbox, policy preservation, and combined saves. Real OpenSSL probes in the browser checked Fedora's bundle and hashed system trust, an accessible disposable chroot copy, and missing, inaccessible, and symlinked chroot entries. Unknown trust paths and advanced trust settings were blocked. No live write was sent.
- SMTP authentication detection, Fedora 45 / Cockpit 374: native checks found Cyrus and preferred `hash`; the optional mechanism viewer was unavailable. Disposable configurations covered all classifications, service overrides, and command failure. Dummy inline values did not appear in browser messages, console output, or the visible system journal. LMDB selection and mechanism reports were simulated. Real limited access skipped the probe, and an intercepted relay/TLS save succeeded even when the probe failed.
- SMTP credential staging, Fedora 45 / Postfix 3.11.7: disposable `hash` maps verified exact relay keys, private file modes, enforcing SELinux labels, and cleanup after a forced native `postmap` failure. LMDB generation and the Cockpit tracing guard were exercised with simulated responses only.

## Build and release infrastructure

### GitHub Workflows

- Adapt inherited project-board, bot, container-update, and disabled release workflows to the independent repository.
- Verify effective workflow permissions, required secrets (including `GH_PROJECT`), and library updater configuration-directory assumptions through controlled runs.

### Continuous Integration

- Configure GitHub Actions PR checks using existing build and code-quality targets.
- Verify Packit enablement and obtain passing packaging and test runs for configured targets.
- Validate existing RPM and Arch packaging and release workflow before publishing.

### Dependencies

- Recover reported npm security advisory details and verify against the resolved dependency tree.
- Review Dependabot update policy, major-version exclusions, and stale PatternFly 5 comment.
