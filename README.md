# cockpit-notifications
A Cockpit module for managing system-wide notification methods and native Linux service notifications.

Under **Methods**, select **Configure** next to Email to open the **Email** page. It lists
Postfix as the only delivery provider and checks whether it is installed on the managed
system each time the page opens. The check uses Cockpit's shared package
manager, which selects the available backend. If the package manager is unavailable or
reports a query error, the page shows that the installation status could not be determined.
When Postfix is missing, **Install** is available with Cockpit administrative access.
Cockpit's standard software installation dialog handles confirmation, dependencies,
progress, and installation errors. The Email page stays open and checks the package
status again after the installer closes.

When Postfix is installed, **Configure** opens the **Postfix** page. The primary instance
is identified in the order reported by `postmulti -l -a`, followed by registered secondary
instances, even if unnamed or disabled for multi-instance operation. Unnamed instances
are listed by their configuration directory. Select an instance to open its SMTP settings.
Use the breadcrumbs or browser history to navigate between pages. Instance pages can
be bookmarked and reloaded; if an instance is no longer registered, the page reports
that it is unavailable.

With Cockpit administrative access, **Create instance** adds a named, disabled
secondary instance using `postmulti` and its stock configuration. If multi-instance
support has not been initialized, the dialog asks for explicit consent to update the
primary's settings. Creation requires unused configuration, queue, and data paths;
it does not import an existing instance. On SELinux systems the application uses
`restorecon` on the new directories. It refreshes discovery after each attempt and
reports incomplete creation or labeling without trying to undo native changes.
Avoid running another Postfix instance-management operation at the same time.

The SMTP form reads instance-wide settings using
unprivileged Postfix commands and flags settings it cannot represent instead of
approximating them. It distinguishes required encryption from certificate verification
and identifies the active Postfix name-matching policy (`verify` or `secure`). It does
not show per-service overrides or read existing credentials. Postfix instances are shared
with other applications. **Save**, **Username**, and **Password** are disabled.
The app does not enable instances or start, stop, or reload the Postfix service.
Normal distribution-specific package installation behavior still applies.

When Postfix is not installed, the Email page reports the path of the first non-empty
regular file it finds, checking `/etc/postfix/main.cf` before `/etc/postfix/main.cf.rpmsave`.
The check uses file metadata only; it does not read or validate the contents. The page
reports filesystem errors separately. This check requires a Cockpit bridge with `fsinfo` support.

**Sources** lists Software RAID (mdadm), Disk health (smartd), and Automatic updates.
Their **Configure** buttons remain disabled.
