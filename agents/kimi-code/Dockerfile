# Kimi Code CLI (Moonshot AI), from the official npm package.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

ARG AGENT_VERSION=2.11.1
# dist.integrity of @moonshot-ai/kimi-code@2.11.1 in the npm registry.
ARG AGENT_INTEGRITY=sha512-uNtYZ1jlPOm6cpFPFUdMmFKkkFys4Jdsv88tZWSzRl+oQq0ambL6p9woCEcxg5dM6+FVnUEPeGwFmigLCsPgZg==

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash ca-certificates curl git less locales nano \
      openssh-client openssl ripgrep tmux \
 && rm -rf /var/lib/apt/lists/*

# npm verifies the platform package against the registry the same way.
RUN set -eu; \
    curl -fsSL "https://registry.npmjs.org/@moonshot-ai/kimi-code/-/kimi-code-$AGENT_VERSION.tgz" -o /tmp/agent.tgz; \
    test "sha512-$(openssl dgst -sha512 -binary /tmp/agent.tgz | openssl base64 -A)" = "$AGENT_INTEGRITY"; \
    npm install -g --ignore-scripts /tmp/agent.tgz; \
    rm -f /tmp/agent.tgz; \
    HOME=/tmp/build kimi --version; \
    rm -rf /tmp/build /root/.npm

RUN userdel node && groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
