# Pi coding agent (Earendil) — installed from the official npm package at
# an exact version, with --ignore-scripts as the maker's README prescribes
# for npm installs. The tarball's SHA512 integrity is checked against npm
# registry metadata before install. Node.js >= 22.19 required (maker).
# Docs: https://github.com/earendil-works/pi (packages/coding-agent)
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=1.12.0
# dist.integrity of @earendil-works/pi-coding-agent@1.12.0 in npm registry.
ARG AGENT_INTEGRITY=sha512-DI7YaoRnLoudJD1Foj+eN1aqTuXowMkM8Biix+IAstlSNPOMSdcESqQO8/YGLenf/JZOBzt5Cgc4FZs+ZANtXQ==

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash bubblewrap ca-certificates curl git less locales nano \
      openssh-client openssl ripgrep tmux \
 && sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
    curl -fsSL "https://registry.npmjs.org/@earendil-works/pi-coding-agent/-/pi-coding-agent-$AGENT_VERSION.tgz" -o /tmp/pi.tgz; \
    actual="sha512-$(openssl dgst -sha512 -binary /tmp/pi.tgz | openssl base64 -A)"; \
    test "$actual" = "$AGENT_INTEGRITY"; \
    npm install -g --ignore-scripts /tmp/pi.tgz; \
    rm -f /tmp/pi.tgz; \
    HOME=/tmp/pi-build-home pi --version; \
    rm -rf /tmp/pi-build-home

# The node base image already has a uid/gid 1000 user ("node"); replace it.
RUN userdel node 2>/dev/null || true; groupdel node 2>/dev/null || true; \
    groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
