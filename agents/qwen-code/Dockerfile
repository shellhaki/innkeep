# Qwen Code (Alibaba), from the official npm package.
FROM node:22-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6

ARG AGENT_VERSION=0.32.0
# dist.integrity of @qwen-code/qwen-code@0.32.0 in the npm registry.
ARG AGENT_INTEGRITY=sha512-Yye8f7IZruGbcklcaGvpmr48gfWhbvjj+4FynkNNbihc2BlFT2YTzjqBAsMBW8mm/6x7Y1pIssao83NXOLaFhg==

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
    curl -fsSL "https://registry.npmjs.org/@qwen-code/qwen-code/-/qwen-code-$AGENT_VERSION.tgz" -o /tmp/agent.tgz; \
    test "sha512-$(openssl dgst -sha512 -binary /tmp/agent.tgz | openssl base64 -A)" = "$AGENT_INTEGRITY"; \
    npm install -g --ignore-scripts /tmp/agent.tgz; \
    rm -f /tmp/agent.tgz; \
    HOME=/tmp/build qwen --version; \
    rm -rf /tmp/build /root/.npm

RUN userdel node && groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
