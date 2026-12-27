# Hermes Agent (Nous Research), a thin layer on the maker's official image.
# The official entrypoint supervises services as root. This layer skips it, so everything
# runs as user 1000 with its state in the home volume.
FROM nousresearch/hermes-agent:v1.1.1@sha256:ddd4943cdf27b97202d3d045490bc4413cddfffd7d91ba7b04f06964b977ec6f

ARG AGENT_VERSION=1.1.1
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends less nano tmux \
 && rm -rf /var/lib/apt/lists/* \
 && install -d -o 1000 -g 1000 /home/agent /workspace

ENV HOME=/home/agent HERMES_HOME=/home/agent/.hermes HERMES_WRITE_SAFE_ROOT=/
USER 1000:1000
WORKDIR /workspace
ENTRYPOINT []
CMD ["sleep", "infinity"]
