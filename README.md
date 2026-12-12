# cockpit-notifications
A Cockpit module for managing system-wide notification methods and native Linux service notifications.

Under **Methods**, select **Configure** next to Email to open the **Email configuration**
dialog. It lists Postfix as the only delivery provider and checks whether it is installed
on the managed system each time the dialog opens. The check uses Cockpit's shared package
manager, which selects the available backend. If the package manager is unavailable or
reports a query error, the dialog shows that the installation status could not be determined.
The **Install** and **Configure** actions are disabled, and the dialog does not change settings.

When Postfix is not installed, the dialog reports the path of the first non-empty
regular file it finds, checking `/etc/postfix/main.cf` before `/etc/postfix/main.cf.rpmsave`.
The check uses file metadata only; it does not read or validate the contents. The dialog
reports filesystem errors separately. This check requires a Cockpit bridge with `fsinfo` support.

**Sources** lists Software RAID (mdadm), Disk health (smartd), and Automatic updates.
Their **Configure** buttons remain disabled.
