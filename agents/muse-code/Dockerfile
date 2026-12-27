# Muse Code (Meta) — the maker's linux-x64 release artifact, installed
# at an exact version and verified against the SHA256 in Meta's release
# manifest (the same manifest the official launcher verifies against).
#   channel:  https://api.meta.ai/muse-code/channels/muse-stable
#   manifest: per-version manifest.json (see notes.md for the live values)
# The bare native binary is installed under /opt (outside /home/agent);
# using the launcher instead would self-update hourly and drift the pin.
FROM debian:bookworm-slim@sha256:89752e4ca018819124905ecbc6990f385c0e2aab3b7cf7ccb104d7ad3fc5ab5b

ARG AGENT_VERSION=1.5.5-R11585.1
# x86_linux artifact checksum + size from the signed-by-distribution
# release manifest for AGENT_VERSION. Update together.
ARG AGENT_SHA256=cd34211ca3e22a1847108c0ea2631a54f5e682b5c4ccda2312443685cde409af
ARG AGENT_SIZE=562870904

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent \
    PATH=/opt/muse:$PATH

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash bubblewrap ca-certificates curl git less locales nano \
      openssh-client ripgrep tmux \
 && sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
    base="https://lookaside.facebook.com/lookaside/muse/download/?channel=muse&version=$AGENT_VERSION"; \
    curl -fsSL "$base&file=manifest.json" -o /tmp/manifest.json; \
    grep -q "\"version\":\"$AGENT_VERSION\"" /tmp/manifest.json; \
    grep -q "\"x86_linux\"[^}]*\"checksum\":\"$AGENT_SHA256\"" /tmp/manifest.json; \
    grep -q "\"x86_linux\"[^}]*\"size\":$AGENT_SIZE" /tmp/manifest.json; \
    install -d /opt/muse; \
    curl -fsSL "$base&file=muse-x86-linux" -o /opt/muse/muse; \
    test "$(wc -c < /opt/muse/muse | tr -d ' ')" = "$AGENT_SIZE"; \
    echo "$AGENT_SHA256  /opt/muse/muse" | sha256sum -c -; \
    chmod 0755 /opt/muse/muse; \
    rm -f /tmp/manifest.json; \
    HOME=/tmp/muse-build-home /opt/muse/muse --version; \
    rm -rf /tmp/muse-build-home

RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
