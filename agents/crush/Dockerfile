# Crush (Charm), from the maker's release archive, checked against its published checksum.
FROM debian:bookworm-slim@sha256:89752e4ca018819124905ecbc6990f385c0e2aab3b7cf7ccb104d7ad3fc5ab5b

ARG AGENT_VERSION=1.2.1
ARG AGENT_SHA256=08ce8cb885c354d0a6585b48e6cfc188229b192efe31547581cd55a3827908f3

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash ca-certificates curl git less locales nano \
      openssh-client openssl ripgrep tmux \
 && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
    curl -fsSL "https://github.com/charmbracelet/crush/releases/download/v$AGENT_VERSION/crush_${AGENT_VERSION}_Linux_x86_64.tar.gz" -o /tmp/crush.tgz; \
    echo "$AGENT_SHA256  /tmp/crush.tgz" | sha256sum -c -; \
    tar -xzf /tmp/crush.tgz -C /tmp; \
    install -m 0755 "/tmp/crush_${AGENT_VERSION}_Linux_x86_64/crush" /usr/local/bin/crush; \
    rm -rf /tmp/crush*; \
    HOME=/tmp/build crush --version; \
    rm -rf /tmp/build

RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
