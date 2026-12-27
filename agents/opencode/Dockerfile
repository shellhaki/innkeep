# OpenCode (v2 CLI) — installed from the official npm package at an exact
# version. The main tarball's SHA512 integrity is checked against the value
# published in npm registry metadata before install; npm then fetches the
# matching per-platform package (@opencode/cli-linux-x64), whose integrity
# npm verifies against registry metadata the same way.
# Docs: https://opencode.ai/docs/
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=2.6.7
# dist.integrity of @opencode/cli@2.6.7 in the npm registry.
ARG AGENT_INTEGRITY=sha512-T+EDqxKaa84+A3nfkIGPg6V6GTpHe8lCbeSGCMDELCbX3D9B+IzOW4+i9diM8sOx45HVUWwgrtdYBTQQz3cTkA==

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash ca-certificates curl git less locales nano \
      openssh-client openssl ripgrep tmux \
 && sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*

# Build with a throwaway HOME: the package postinstall runs the binary,
# which otherwise creates root-owned state dirs under /home/agent.
RUN set -eu; \
    export HOME=/tmp/opencode-build-home; mkdir -p "$HOME"; \
    curl -fsSL "https://registry.npmjs.org/@opencode/cli/-/cli-$AGENT_VERSION.tgz" -o /tmp/opencode.tgz; \
    actual="sha512-$(openssl dgst -sha512 -binary /tmp/opencode.tgz | openssl base64 -A)"; \
    test "$actual" = "$AGENT_INTEGRITY"; \
    npm install -g /tmp/opencode.tgz; \
    rm -f /tmp/opencode.tgz; \
    opencode --version; \
    rm -rf /tmp/opencode-build-home /home/agent/.local /home/agent/.cache /home/agent/.npm

# The node base image already has a uid/gid 1000 user ("node"); replace it.
RUN userdel node 2>/dev/null || true; groupdel node 2>/dev/null || true; \
    groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
