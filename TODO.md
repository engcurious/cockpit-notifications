# TODO

## Compatibility
- Verify compatibility with older Cockpit versions.
- Determine and document the minimum supported version.
- Update `manifest.json`, which currently requires Cockpit 137.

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
- Test on different Linux distributions and Cockpit versions.
- Verify functionality and appearance in light and dark themes.

## Dependencies
- Investigate the reported npm security advisories.
- Review Dependabot configuration and dependency update policies.