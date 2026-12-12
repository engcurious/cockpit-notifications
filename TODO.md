# TODO

## Compatibility
- Verify compatibility with older Cockpit versions.
- Determine and document the minimum supported version.
- Update `manifest.json`, which currently requires Cockpit 137.
- Track upstream improvements to installed-package queries. At the pinned Cockpit revision,
  PackageKit can report a non-success `Finished` without an `ErrorCode` as an empty result,
  the shared API uses `superuser: "try"` without an opt-out, and the DNF5 backend queries
  available as well as installed packages and may load repository metadata.
- Track upstream DNF5 installation error propagation. The pinned backend may log a
  transaction error without passing it to the shared dialog. The Email dialog rechecks
  the installed status rather than inferring success from the dialog closing.

## GitHub Workflows
- Review the inherited Cockpit organization-specific workflows.
- Adapt automation to our independent repository.
- Verify workflow permissions and required secrets.

## Continuous Integration
- Review and configure GitHub Actions CI.
- Automate application builds and code quality checks.
- Investigate Packit integration.

## Testing
- Run the full Cockpit integration test suite.
- Run the updated Postfix browser tests in a Cockpit test environment with `aiohttp`.
  The dialog flow, permission changes, cancellation, failure, success, focus, and
  residual detection were exercised in running Cockpit using simulated responses.
- Verify actual Postfix installation, transaction errors, and cancellation where supported
  on disposable Fedora, RHEL, Debian, and Ubuntu systems, covering both shared backends
  and real limited-access sessions. No package was installed or removed on the development host.
- Verify Postfix detection on a host where Postfix is already installed and against
  the PackageKit backend on Debian or Ubuntu.
- Verify residual Postfix detection with real empty, non-empty, and inaccessible files in
  disposable Fedora, RHEL, Debian, and Ubuntu test environments; check `fsinfo` support
  on older bridges.
- Test on different Linux distributions and Cockpit versions.
- Verify functionality and appearance in light and dark themes.

## Dependencies
- Reevaluate adopting Cockpit's shared `hooks.ts` functionality when additional native hooks are needed.
  Currently, importing `useEvent` requires adding Cockpit's `dequal` dependency. Retain the
  existing lightweight React subscription until adopting the shared hooks provides sufficient benefit.
- Investigate the reported npm security advisories.
- Review Dependabot configuration and dependency update policies.