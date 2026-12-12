# TODO

## Functionality

### Email — Postfix

- Investigate and implement native `postmulti` instance creation, registration, permissions, and systemd integration. Instance discovery is implemented.
- Implement native SMTP credential management, configuration validation and saving, service management, and test email delivery incrementally.

### Notification sources

- Verify how mdadm, smartd, and automatic updates can submit mail to a secondary instance without custom wrappers.

## Architecture and technical improvements

- Document the supported SMTP configuration subset; preserve unrelated settings and reject unsafe writes to complex configurations.
- Before enabling Save, preserve `verify` versus `secure` and account for certificate trust and name-matching settings.
- Reevaluate native JSON output (`postmulti -j`, `postconf -j`, Postfix 3.11+) once the minimum supported version is established. Retain text parsing until switching is justified.
- Reevaluate Cockpit shared hooks when needed; retain the lightweight React subscription rather than adding `dequal` solely for `useEvent`.
- Recheck upstream package-query limitations at the next Cockpit pin update: PackageKit non-success `Finished` without `ErrorCode`, mandatory `superuser: "try"`, and DNF5 scope `all` potentially loading repository metadata.
- Track upstream DNF5 installation error propagation. The app redetects installation status because the pinned backend may log failures without rejecting.

## Compatibility

- Establish a tested distribution and version matrix, including older Postfix and Cockpit/bridge versions; document minimum supported versions and update the current Cockpit 137 manifest requirement.
- Verify `/usr/sbin/postmulti` and `/usr/sbin/postconf` on supported distributions. Fedora 45 paths are confirmed; Debian/Ubuntu package lists are not runtime verification. Review stderr handling without exposing sensitive values.
- Track Fedora Postfix queue-directory packaging issue [#2587704](https://bugzilla.redhat.com/show_bug.cgi?id=2587704) and verify data-directory creation on first service start on a disposable system.

## Testing

### Outstanding verification

- Run focused Postfix browser tests and the full Cockpit integration suite; resolve missing `aiohttp` and test VM images.
- Verify actual Postfix installation on RHEL, Debian, Ubuntu, and additional Fedora versions, covering both shared package-manager backends.
- Verify already-installed package detection through PackageKit on Debian/Ubuntu.
- Verify real cancellation where supported, transaction errors, and limited-access sessions on disposable systems.
- Verify real named, unnamed, and disabled secondary instances, including limited-access reads.
- Verify advanced relay routing, TLS policy maps, verified STARTTLS, implicit TLS, and legacy TLS settings. Per-service overrides remain out of scope.
- Verify real empty, non-empty, and inaccessible residual configuration files, including older bridges' `fsinfo` support.
- Complete light and dark theme verification, including installer and warning/error states.
- Run these checks against the supported distribution/version matrix.

### Recorded verification results

- Fedora 45: native installer installed Postfix 3.11.7-1.fc45.x86_64 and resolved dependencies (including libdb); Email reopened with refreshed installation status. Configure was disabled at that milestone; service remained inactive and disabled.
- Fedora 45 / Cockpit 374: actual installed-package detection, primary SMTP settings, keyboard navigation, dialog focus, and light/dark SMTP smoke tests passed. Discovery uses one native listing command. Secondary instances, invalid listings, cancellation, stale results, TLS variants, and installation/permission/residual-file scenarios were exercised with simulated responses, not real transactions.
- Latest audit: `make` and `make codecheck` passed (optional mypy, ruff, and vulture checks skipped); automated browser tests blocked by missing `aiohttp`. No Postfix configuration or service-state changes.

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
