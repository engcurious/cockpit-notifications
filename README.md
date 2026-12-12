# cockpit-notifications
A Cockpit module for managing system-wide notification methods and native Linux service notifications.

Under **Methods**, select **Configure** next to Email to open the **Email configuration**
dialog. It lists Postfix as the only delivery provider and checks whether it is installed
on the managed system each time the dialog opens. The check uses Cockpit's shared package
manager, which selects the available backend. If the package manager is unavailable or
reports a query error, the dialog shows that the installation status could not be determined.
When Postfix is missing, **Install** is available with Cockpit administrative access.
It replaces the Email dialog with Cockpit's standard software installation dialog, which
handles confirmation, dependencies, progress, and installation errors. After installation
or cancellation, the Email dialog reopens and checks the package status again.

When Postfix is installed, **Configure** opens the SMTP form with the primary instance
selected from the start order reported by `postmulti -l -a`. The selector includes
registered secondary instances, even if unnamed or disabled for multi-instance
operation. The form reads instance-wide settings using
unprivileged Postfix commands and flags settings it cannot represent instead of
approximating them. It distinguishes required encryption from certificate verification
and identifies the active Postfix name-matching policy (`verify` or `secure`). It does
not show per-service overrides or read existing credentials. Postfix instances are shared
with other applications. **Create instance**, **Save**, **Username**, and **Password**
are disabled; the app does not edit Postfix configuration or manage its service.
Normal distribution-specific package installation behavior still applies.

When Postfix is not installed, the dialog reports the path of the first non-empty
regular file it finds, checking `/etc/postfix/main.cf` before `/etc/postfix/main.cf.rpmsave`.
The check uses file metadata only; it does not read or validate the contents. The dialog
reports filesystem errors separately. This check requires a Cockpit bridge with `fsinfo` support.

**Sources** lists Software RAID (mdadm), Disk health (smartd), and Automatic updates.
Their **Configure** buttons remain disabled.
