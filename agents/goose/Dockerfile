# Goose CLI (Block / AAIF) — the maker's official linux-x86_64 release
# binary at an exact version. The maker publishes no checksum file, so the
# tarball SHA256 below was computed from the artifact downloaded from the
# official GitHub release and is pinned here; the build fails on mismatch.
# Docs: https://goose-docs.ai/docs/getting-started/installation
FROM debian:bookworm-slim@sha256:89752e4ca018819124905ecbc6990f385c0e2aab3b7cf7ccb104d7ad3fc5ab5b

ARG AGENT_VERSION=1.64.0
# SHA256 of goose-x86_64-unknown-linux-gnu.tar.gz in the v1.64.0 release.
ARG AGENT_SHA256=a0a1f491f9adf74ed78ba81c0b75465aac3d7ff41dade4ff38c818336ad36b00

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent \
    PATH=/opt/goose:$PATH

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash bubblewrap ca-certificates curl git less locales nano \
      openssh-client ripgrep tmux \
 && sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
    url="https://github.com/aaif-goose/goose/releases/download/v$AGENT_VERSION/goose-x86_64-unknown-linux-gnu.tar.gz"; \
    curl -fsSL "$url" -o /tmp/goose.tar.gz; \
    echo "$AGENT_SHA256  /tmp/goose.tar.gz" | sha256sum -c -; \
    install -d /opt/goose; \
    tar -xzf /tmp/goose.tar.gz -C /opt/goose; \
    rm -f /tmp/goose.tar.gz; \
    chmod 0755 /opt/goose/goose; \
    HOME=/tmp/goose-build-home /opt/goose/goose --version; \
    rm -rf /tmp/goose-build-home

RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache \
      /home/agent/.config/goose

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
