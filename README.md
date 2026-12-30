# Cockpit Notifications

View and manage email alerts for Linux services in the [Cockpit](https://cockpit-project.org/) web console.

![Cockpit Notifications overview](docs/screenshots/overview.png)

## Features

- See live service status and expand **Not installed** to find missing services.
- Review notification settings as they change on the host.
- Keep unsaved edits when another administrator changes the same configuration.
- See whether a running `auditd` accepted your changes after saving.

## Supported services

The dashboard tracks installation and runtime status for all eight services.

| Service | Purpose | Email settings |
| --- | --- | --- |
| auditd | Audit log monitoring | View and edit |
| smartd | Disk health monitoring | View only |
| mdadm | Software RAID monitoring | Planned |
| NUT | UPS monitoring | Planned |
| crond | Scheduled jobs | Planned |
| DNF Automatic | Automatic updates | Planned |
| Keepalived | High availability | Planned |
| logrotate | Log rotation | Planned |