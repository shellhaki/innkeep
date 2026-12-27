# GitHub Copilot CLI — installed from the official npm package at an exact
# version (Node.js 22+ required per GitHub's install docs). The tarball's
# SHA512 integrity is checked against npm registry metadata before install.
# Docs: https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=1.0.129
# dist.integrity of @github/copilot@1.0.129 in the npm registry.
ARG AGENT_INTEGRITY=sha512-UT56Hs6lRB7NJwyk+05LgadZuGA/r7iMcCiL5piczOSr4z6EalUwrln1KOkrG2N5JEoGHFqbc0Pt78l5BWnAjw==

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
    curl -fsSL "https://registry.npmjs.org/@github/copilot/-/copilot-$AGENT_VERSION.tgz" -o /tmp/copilot.tgz; \
    actual="sha512-$(openssl dgst -sha512 -binary /tmp/copilot.tgz | openssl base64 -A)"; \
    test "$actual" = "$AGENT_INTEGRITY"; \
    npm install -g /tmp/copilot.tgz; \
    rm -f /tmp/copilot.tgz; \
    HOME=/tmp/copilot-build-home copilot --version; \
    rm -rf /tmp/copilot-build-home

# The node base image already has a uid/gid 1000 user ("node"); replace it.
RUN userdel node 2>/dev/null || true; groupdel node 2>/dev/null || true; \
    groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
