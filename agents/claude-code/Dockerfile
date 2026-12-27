# Claude Code (Anthropic) — pinned native binary, verified against the
# GPG-signed release manifest. Docs: https://code.claude.com/docs/en/setup
# The binary is installed under /opt (outside /home/agent) because a named
# volume covers /home/agent; the native installer's default ~/.local location
# would put the program inside that volume.
FROM debian:bookworm-slim@sha256:89752e4ca018819124905ecbc6990f385c0e2aab3b7cf7ccb104d7ad3fc5ab5b

ARG AGENT_VERSION=2.1.358
# SHA256 of the linux-x64 binary in the signed 2.1.358 manifest
# (https://downloads.claude.ai/claude-code-releases/2.1.358/manifest.json).
# Update together with AGENT_VERSION.
ARG AGENT_SHA256=b4867406bbf4053e627d466a46dde08b509962e4f0cd240deefc08ed440617d5

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/home/agent \
    PATH=/opt/claude-code:$PATH

# bubblewrap + socat: required by Claude Code's built-in Bash sandbox on Linux
# (https://code.claude.com/docs/en/sandbox-setup#set-up-linux-and-wsl2).
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash bubblewrap ca-certificates curl git gnupg jq less locales nano \
      openssh-client ripgrep socat tmux \
 && sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && rm -rf /var/lib/apt/lists/*

# Download the exact release binary and verify it: GPG signature over the
# release manifest (fingerprint pinned from Anthropic's setup docs), then the
# binary's SHA256 against both the manifest and AGENT_SHA256.
RUN set -eu; \
    export GNUPGHOME="$(mktemp -d)"; chmod 700 "$GNUPGHOME"; \
    key_url="https://downloads.claude.ai/keys/claude-code.asc"; \
    curl -fsSL "$key_url" | gpg --import; \
    gpg --fingerprint security@anthropic.com | tr -s " \n" " " | grep -qi "31DD DE24 DDFA B679 F42D 7BD2 BAA9 29FF 1A7E CACE"; \
    rel="https://downloads.claude.ai/claude-code-releases/$AGENT_VERSION"; \
    curl -fsSLO "$rel/manifest.json"; \
    curl -fsSLO "$rel/manifest.json.sig"; \
    gpg --with-fingerprint --verify manifest.json.sig manifest.json; \
    manifest_sha=$(jq -r '.platforms["linux-x64"].checksum' manifest.json); \
    test "$manifest_sha" = "$AGENT_SHA256"; \
    install -d /opt/claude-code; \
    curl -fsSL "$rel/linux-x64/claude" -o /opt/claude-code/claude; \
    echo "$AGENT_SHA256  /opt/claude-code/claude" | sha256sum -c -; \
    chmod 0755 /opt/claude-code/claude; \
    rm -f manifest.json manifest.json.sig; \
    /opt/claude-code/claude --version

RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && install -d -o agent -g agent /home/agent /workspace

USER agent
WORKDIR /workspace
CMD ["sleep", "infinity"]
