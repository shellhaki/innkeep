# Cline CLI, from the official npm package.
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=3.0.77
# dist.integrity of cline@3.0.77 in the npm registry.
ARG AGENT_INTEGRITY=sha512-ieOWBWZW+KzTZegBQTzzJUJ4m/IW28jUgk87Lu1f190tpYyS0QQxFNJ/HXmfd6vQwP+VDR07bGOT8ACibMcixg==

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
    curl -fsSL "https://registry.npmjs.org/cline/-/cline-$AGENT_VERSION.tgz" -o /tmp/agent.tgz; \
    test "sha512-$(openssl dgst -sha512 -binary /tmp/agent.tgz | openssl base64 -A)" = "$AGENT_INTEGRITY"; \
    npm install -g --ignore-scripts /tmp/agent.tgz; \
    rm -f /tmp/agent.tgz; \
    HOME=/tmp/build cline --version; \
    rm -rf /tmp/build /root/.npm

RUN userdel node && groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
