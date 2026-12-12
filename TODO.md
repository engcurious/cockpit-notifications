# TODO

## Compatibility
- Verify compatibility with older Cockpit versions.
- Determine and document the minimum supported version.
- Update `manifest.json`, which currently requires Cockpit 137.
- Track upstream improvements to installed-package queries. At the pinned Cockpit revision,
  PackageKit can report a non-success `Finished` without an `ErrorCode` as an empty result,
  the shared API uses `superuser: "try"` without an opt-out, and the DNF5 backend queries
  available as well as installed packages and may load repository metadata.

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
- Run the updated Postfix dialog tests in a Cockpit test environment with `aiohttp`.
- Verify Postfix detection on a host where Postfix is already installed and against
  the PackageKit backend on Debian or Ubuntu.
- Verify residual Postfix detection with real empty, non-empty, and inaccessible files in
  disposable Fedora, RHEL, Debian, and Ubuntu test environments; check `fsinfo` support
  on older bridges.
- Test on different Linux distributions and Cockpit versions.
- Verify functionality and appearance in light and dark themes.

## Dependencies
- Investigate the reported npm security advisories.
- Review Dependabot configuration and dependency update policies.