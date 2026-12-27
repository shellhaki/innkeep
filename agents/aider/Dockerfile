# Aider, from its official PyPI wheel. Aider pins every dependency to an exact version.
FROM python:3.12-slim-bookworm@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2

ARG AGENT_VERSION=0.86.2
ARG AGENT_SHA256=64f6a0c66c9f4633ad9f479bca3e64ebcba02b9da03c6b604b74a44736b2416e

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
    mkdir /tmp/wheel; \
    pip download --no-cache-dir --no-deps --only-binary :all: -d /tmp/wheel "aider-chat==$AGENT_VERSION"; \
    echo "$AGENT_SHA256  /tmp/wheel/aider_chat-$AGENT_VERSION-py3-none-any.whl" | sha256sum -c -; \
    pip install --no-cache-dir /tmp/wheel/*.whl; \
    rm -rf /tmp/wheel; \
    HOME=/tmp/build aider --version; \
    rm -rf /tmp/build

RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace /home/agent/.cache

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
