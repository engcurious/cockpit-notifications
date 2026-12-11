
# Official Cockpit development environment
FROM ghcr.io/cockpit-project/tasks:latest

USER root

# Cockpit runtime and notification backends
RUN dnf install -y \
    cockpit \
    cockpit-ws \
    cockpit-bridge \
    cockpit-system \
    postfix \
    msmtp \
    mdadm \
    smartmontools \
    sudo \
    shadow-utils \
    && dnf clean all

# VS Code development user
RUN useradd --create-home \
    --uid 1000 \
    --shell /bin/bash vscode \
    && echo "vscode ALL=(ALL) NOPASSWD:ALL" \
    > /etc/sudoers.d/vscode \
    && chmod 0440 /etc/sudoers.d/vscode

WORKDIR /workspaces

EXPOSE 9090

CMD ["/bin/bash"]
