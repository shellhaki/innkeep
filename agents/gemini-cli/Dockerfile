# Gemini CLI (Google) — installed from the official npm package at an
# exact version; the tarball's SHA512 integrity is checked against the
# value published in npm registry metadata before install.
# Docs: https://geminicli.com/docs/get-started/authentication
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=0.74.1
# dist.integrity of @google/gemini-cli@0.74.1 in the npm registry.
ARG AGENT_INTEGRITY=sha512-QeBEtT+qh/1nqv+MxV6gGlGNzitJ0X5B2cy77vmAz35vlcwxYYGua1H7KsSn38MUsEceL7IqV7Ok/kgoAb/ZJg==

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
    curl -fsSL "https://registry.npmjs.org/@google/gemini-cli/-/gemini-cli-$AGENT_VERSION.tgz" -o /tmp/gemini-cli.tgz; \
    actual="sha512-$(openssl dgst -sha512 -binary /tmp/gemini-cli.tgz | openssl base64 -A)"; \
    test "$actual" = "$AGENT_INTEGRITY"; \
    npm install -g /tmp/gemini-cli.tgz; \
    rm -f /tmp/gemini-cli.tgz; \
    HOME=/tmp/gemini-build-home gemini --version; \
    rm -rf /tmp/gemini-build-home

# The node base image already has a uid/gid 1000 user ("node"); replace it.
# Seed user settings with auto-update off (general.enableAutoUpdate,
# default true per docs); the file lands in the fresh home volume.
RUN userdel node 2>/dev/null || true; groupdel node 2>/dev/null || true; \
    groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache /home/agent/.gemini \
 && printf '{\n  "general": {\n    "enableAutoUpdate": false\n  }\n}\n' \
      > /home/agent/.gemini/settings.json \
 && chown agent:agent /home/agent/.gemini/settings.json

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
