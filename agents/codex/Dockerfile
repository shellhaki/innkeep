# Codex CLI (OpenAI) — installed from the official npm package at an
# exact version. The tarball's SHA512 integrity is checked against the value
# published in npm registry metadata before install; npm then fetches the
# matching per-platform package (@openai/codex-linux-x64), whose integrity
# npm verifies against registry metadata the same way.
# Docs: https://developers.openai.com/codex/cli
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=0.180.0
# dist.integrity of @openai/codex@0.180.0 in the npm registry.
ARG AGENT_INTEGRITY=sha512-zzTQhaseqFwVMeOSQmZEsNfdB/WfNwntpu2AQ9LBpolgdCPJswsdPSbjqT4e4jzrUjM/bcNyCtzoVEfk3UUNXA==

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
    curl -fsSL "https://registry.npmjs.org/@openai/codex/-/codex-$AGENT_VERSION.tgz" -o /tmp/codex.tgz; \
    actual="sha512-$(openssl dgst -sha512 -binary /tmp/codex.tgz | openssl base64 -A)"; \
    test "$actual" = "$AGENT_INTEGRITY"; \
    npm install -g /tmp/codex.tgz; \
    rm -f /tmp/codex.tgz; \
    HOME=/tmp/codex-build-home codex --version; \
    rm -rf /tmp/codex-build-home /root/.codex

# The node base image already has a uid/gid 1000 user ("node"); replace it.
RUN userdel node 2>/dev/null || true; groupdel node 2>/dev/null || true; \
    groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace \
 && install -d -o agent -g agent /home/agent/.codex \
 && printf 'check_for_update_on_startup = false\n' > /home/agent/.codex/config.toml \
 && chown agent:agent /home/agent/.codex/config.toml

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
