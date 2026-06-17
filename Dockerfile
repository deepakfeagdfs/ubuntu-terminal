FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive

# System deps
RUN apt-get update && apt-get install -y \
    curl \
    ca-certificates \
    tar \
    git \
    build-essential \
  && rm -rf /var/lib/apt/lists/*

# Node.js 20
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
  && apt-get install -y nodejs \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependencies first (cache layer)
COPY package.json ./
RUN npm install --omit=dev

# App code
COPY server.js ./

ENV PORT=7860
EXPOSE 7860

CMD ["node", "server.js"]
