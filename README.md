# Cockpit Notifications

An open-source [Cockpit](https://cockpit-project.org/) application for managing Linux system notifications through a single interface, using native Linux services and configuration files.

## Features

- Detect and install Postfix, including detection of leftover configuration files.
- Discover primary and secondary Postfix instances and view their enablement and runtime status.
- Create disabled secondary instances, with multi-instance initialization and SELinux labeling where needed.
- Save SMTP relay, encryption, and certificate verification settings, and view authentication status.

## Usage

### Notifications

The main page contains two sections:

- **Methods** — configure notification delivery methods.
- **Sources** — configure native Linux notification sources.

### Methods

#### Email

Select **Configure** next to Email to view available email delivery providers.

##### Postfix

The application automatically detects whether Postfix is installed.

- **Install** — opens Cockpit's native package installation dialog. Requires administrative access.
- **Configure** — opens the Postfix instances page.

If Postfix is not installed but configuration files remain on the system, the application displays their location.

##### Postfix instances

Lists the primary instance and all registered secondary instances, including disabled and unnamed instances.

- **Instance** — opens the instance's SMTP settings.
- **Enabled** — shows whether the instance is enabled for Postfix multi-instance management, not whether systemd starts it at boot. An uninitialized primary shows **No**; standalone Postfix can still run.
- **Runtime** — shows whether the instance is currently running. Checking requires administrative access. If Postfix does not return a recognizable status, the table shows **Unable to determine**.

Status is refreshed when you open the list, after instance creation, and when administrative access changes. It is not continuously monitored.

**Create instance**

Opens a dialog for creating a new secondary Postfix instance.

- **Instance name** — specifies the name of the new instance with the required `postfix-` prefix.
- **Initialize multi-instance support on the primary** — displayed only when initialization is required.
- **Create** — creates and registers the instance.
- **Cancel** — closes the dialog without making changes.

New instances remain disabled. Existing configurations are preserved, and SELinux labeling is applied where required.

##### Instance configuration

Select an instance to view its SMTP settings:

- SMTP server and port.
- Encryption and certificate verification.
- SMTP authentication status.

With administrative access, you can save the relay host, port, encryption, and
certificate verification for an instance with standard outbound routing and no
SMTP authentication.
Use `mail.example.com` to allow MX lookup or `[mail.example.com]` to connect
directly. Leave both fields empty to restore normal Postfix destination routing
when the selected TLS mode allows it. Implicit TLS requires a bracketed host and a port; certificate
verification requires a bracketed DNS hostname. Advanced routing, TLS policies,
service overrides, and nonstandard file metadata can make the relay read-only.
If the configuration changes externally, reload the form before saving.

Encryption supports None, Opportunistic STARTTLS, Required STARTTLS, and
Implicit TLS. An existing Postfix default is left alone unless you choose an
explicit mode. To remove a saved explicit setting and return to the native
default, use Postfix administration tools. Certificate verification requires
Required STARTTLS or Implicit TLS. Enabling it uses Postfix's `secure` policy;
existing `verify` and `secure` policies are preserved until you turn verification
off. With mandatory encryption and verification off, Postfix uses `encrypt`.
Authentication is read-only. Credentials are not read or displayed.
With administrative access, the form reports whether authentication is not
configured, has compatible policy without credentials, uses an external
password map, or has unsupported settings. Existing maps are not adopted.
It reports the preferred available `hash` or `lmdb` backend, using the
instance's default when supported. If the optional Cyrus SASL plugin viewer
cannot confirm PLAIN or LOGIN support, mechanism availability is unverified.

The internal credential staging operation can generate and verify a private
native password map for a future save. It is not exposed in the form and
does not change `main.cf` or activate authentication.

Verification uses the existing operating system CA bundle or OpenSSL hashed
directory configured in Postfix. The form checks that the configured trust is
usable without changing any CA settings. A CA bundle is loaded before chroot;
a CA directory used by chrooted SMTP services must have accessible copies of the
system's hashed certificates inside the jail. Custom CA configurations are not
supported.

Saving updates only the changed SMTP parameters on disk. A running instance
should be reloaded separately to apply changes predictably.

### Sources

The following notification sources are listed but cannot yet be configured:

- Software RAID (mdadm)
- Disk health (smartd)
- Automatic updates

## Development status

The application is under active development and has been tested on Fedora 45 with Cockpit 374.

Custom CA and SMTP credential management, service management, test email delivery, and notification sources are not yet implemented. See [TODO.md](TODO.md) for outstanding work.

## Development

With Cockpit and the [Starter Kit](https://github.com/cockpit-project/starter-kit) build prerequisites installed:

```sh
git clone https://github.com/engcurious/cockpit-notifications.git
cd cockpit-notifications
make
make devel-install
```

Open **Notifications** in Cockpit. Run `make codecheck` to check the code.

## License

LGPL-2.1
