# TODO

## Functionality

### Email — Postfix

- Investigate native `postmulti` instance creation, registration, permissions, and systemd integration.
- Implement native credential management, configuration validation and saving, service management, and test email delivery incrementally.

### Notification sources

- Verify how each notification source can submit mail to a secondary instance without custom wrappers.

## Architecture and technical improvements

- Limit SMTP configuration support to a documented subset; preserve unrelated settings and reject unsafe writes to complex configurations.
- Before enabling SMTP Save, preserve the distinction between `verify` and `secure`
  and account for existing certificate trust and name-matching settings rather than
  deriving a write from the verification checkbox alone.
- Reevaluate native JSON output (`postmulti -j`, `postconf -j`, Postfix 3.11+); retain text parsing until compatibility justifies switching.
- Reevaluate adopting Cockpit's shared `hooks.ts` functionality when additional native hooks are needed.
  Currently, importing `useEvent` requires adding Cockpit's `dequal` dependency. Retain the
  existing lightweight React subscription until adopting the shared hooks provides sufficient benefit.
- Track upstream improvements to installed-package queries. At the pinned Cockpit revision,
  PackageKit can report a non-success `Finished` without an `ErrorCode` as an empty result,
  the shared API uses `superuser: "try"` without an opt-out, and the DNF5 backend queries
  available as well as installed packages and may load repository metadata.
- Track upstream DNF5 installation error propagation. The pinned backend may log a
  transaction error without passing it to the shared dialog. The Email dialog rechecks
  the installed status rather than inferring success from the dialog closing.

## Compatibility

- Verify compatibility with older Cockpit versions.
- Determine and document the minimum supported version.
- Update `manifest.json`, which currently requires Cockpit 137.
- Verify `/usr/sbin/postmulti` and `/usr/sbin/postconf` paths across distributions; review stderr handling without exposing sensitive values.
- Track the Fedora Postfix installation-time queue-directory error (Bugzilla #2587704); verify data-directory creation on first service start.

## Testing

### Outstanding verification

- Run the full Cockpit integration test suite.
- Run the updated Postfix browser tests in a Cockpit test environment with `aiohttp`.
  The dialog flow, permission changes, cancellation, failure, success, focus, and
  residual detection were exercised in running Cockpit using simulated responses.
- Verify actual Postfix installation on RHEL, Debian, Ubuntu, and additional Fedora versions.
  Complete coverage of both shared package-manager backends.
- Verify cancellation where supported, transaction errors, and restricted behavior in real
  limited-access sessions on disposable systems.
- Verify Postfix detection on a host where Postfix is already installed and against
  the PackageKit backend on Debian or Ubuntu.
- Verify SMTP form loading with real registered secondary instances, including unnamed
  and disabled instances, on disposable systems. Check older Postfix versions and
  RHEL, Debian, and Ubuntu, including limited-access read permissions.
- Verify form handling against real deployments with advanced relay routing, TLS policy
  maps, verified STARTTLS and implicit TLS, and legacy TLS settings. Per-service
  overrides are not displayed by this form.
- Verify residual Postfix detection with real empty, non-empty, and inaccessible files in
  disposable Fedora, RHEL, Debian, and Ubuntu test environments; check `fsinfo` support
  on older bridges.
- Test on different Linux distributions and Cockpit versions.
- Verify functionality and appearance in light and dark themes.

### Recorded verification results

- **Verified manually on Fedora 45:** Cockpit Notifications opened the native installation
  dialog, resolved dependencies automatically (including `libdb`), and showed installation
  progress. It installed `postfix-3.11.7-1.fc45.x86_64` and created the default Postfix
  configuration files. The Email configuration dialog reopened automatically and showed
  the refreshed **Installed** status. **Configure** remained disabled, and the Postfix
  service remained inactive and disabled.
- **SMTP form verified on Fedora 45:** the actual primary instance loaded correctly.
  Simulated responses covered instance switching, unnamed and disabled instances,
  unsupported settings, discovery and read errors, and stale results. The TLS controls
  were also checked with simulated encryption-only, verified, and unsupported policies.

## Build and release infrastructure

### GitHub Workflows

- Review the inherited Cockpit organization-specific workflows.
- Adapt automation to our independent repository.
- Verify workflow permissions and required secrets.

### Continuous Integration

- Review and configure GitHub Actions CI.
- Automate application builds and code quality checks.
- Investigate Packit integration.

### Dependencies

- Investigate the reported npm security advisories.
- Review Dependabot configuration and dependency update policies.