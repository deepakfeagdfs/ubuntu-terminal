FROM ubuntu:22.04
ARG UNIQUE_ID=default
RUN apt-get update && apt-get install -y ca-certificates curl git sudo htop neovim openssl && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL https://code-server.dev/install.sh | sh
RUN echo '#!/bin/bash\n\
ID=$(openssl rand -hex 16)\n\
rm -rf /root/.config /root/.local /data/* /workspace/.* /workspace/* 2>/dev/null\n\
export HOME=/tmp/home-$ID\n\
mkdir -p $HOME/.config $HOME/.local/share\n\
touch $HOME/.config/code-server.yaml\n\
exec code-server --bind-addr 0.0.0.0:7860 --auth none --disable-telemetry --disable-update-check --user-data-dir $HOME/.local/share --config $HOME/.config/code-server.yaml /workspace' > /s && chmod +x /s
WORKDIR /workspace
EXPOSE 7860
ENTRYPOINT ["/s"]
