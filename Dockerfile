# Trame — one image, every environment (Coolify builds it on the server from the private repository).
# The databases and the secrets arrive through environment variables at start, never in this image.
FROM node:22-slim
WORKDIR /app
# CI=true: pnpm and corepack never wait for an answer; IPv4 first against a stalling route.
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NODE_OPTIONS=--dns-result-order=ipv4first
# curl first, before any code: Coolify checks the container's health with it, and this layer stays
# cached across releases (Debian's mirrors are slow from the server; IPv4 avoids the stalls).
RUN apt-get -o Acquire::ForceIPv4=true update \
 && apt-get -o Acquire::ForceIPv4=true install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# The programs that copy the database each night (spec 090): the same major version as the database.
RUN install -d /usr/share/postgresql-common/pgdg \
 && curl -4 -fsSL --retry 3 -o /usr/share/postgresql-common/pgdg/key.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
 && . /etc/os-release \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/key.asc] https://apt.postgresql.org/pub/repos/apt $VERSION_CODENAME-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get -o Acquire::ForceIPv4=true update \
 && apt-get -o Acquire::ForceIPv4=true install -y --no-install-recommends postgresql-client-17 \
 && rm -rf /var/lib/apt/lists/*
# Everything belongs to the account that runs it from the start: changing the owner at the end wrote
# every file a second time in the image, and filled the server's disk.
RUN corepack enable && chown node:node /app && install -d -o node -g node -m 700 /copies
USER node
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm once, with a time limit and three tries (a stalled download cut Nettio builds).
RUN for try in 1 2 3; do timeout 120 corepack install && break; echo "pnpm download failed (try $try)"; sleep 10; done \
 && pnpm --version
COPY --chown=node:node . .
# The download cache goes in the same step: a later one would not make the image smaller.
RUN pnpm install --frozen-lockfile && pnpm --filter @trame/web build \
 && rm -rf "$(pnpm store path)" /home/node/.cache/pnpm
# Coolify passes the commit it builds as SOURCE_COMMIT: /health answers it.
ARG SOURCE_COMMIT=dev
ENV NODE_ENV=production APP_VERSION=$SOURCE_COMMIT PORT=3000 NODE_OPTIONS=
EXPOSE 3000
# /health never touches the database (REGLES §2).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/health || exit 1
CMD ["node", "scripts/start.mjs"]
