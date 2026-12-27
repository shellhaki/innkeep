# OpenClaw — thin derivation of the maker's official image, pinned by exact
# version and digest. The official image itself is not suitable unmodified
# for the required layout: its user is "node" (uid 1000) with home
# /home/node, so named volumes mounted at /home/agent and /workspace would
# be fresh root-owned directories the node user cannot write to, and tmux /
# ripgrep / less / an editor are absent. This layer only pre-creates those
# two directories owned by uid 1000 and installs the standard tools; the
# maker's entrypoint, user, and gateway command are unchanged.
# Docs: https://docs.openclaw.ai/install/docker
FROM openclaw/openclaw:2026.12.21@sha256:38464f4e1e145342bb937df81968ef6883ecd02e8db7acb71a1cbf0c00a4d791

USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates less locales nano ripgrep tmux \
 && sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen en_US.UTF-8 \
 && install -d -o node -g node /home/agent /workspace \
 && rm -rf /var/lib/apt/lists/*

USER node
