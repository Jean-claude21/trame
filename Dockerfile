# Trame — one image, every environment (Coolify builds it on the server from the private repository).
# The databases and the secrets arrive through environment variables at start, never in this image.
FROM node:22-slim
WORKDIR /app
# CI=true: pnpm and corepack never wait for an answer; IPv4 first against a stalling route.
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NODE_OPTIONS=--dns-result-order=ipv4first
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm once, with a time limit and three tries (a stalled download cut Nettio builds).
RUN for try in 1 2 3; do timeout 120 corepack install && break; echo "pnpm download failed (try $try)"; sleep 10; done \
 && pnpm --version
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @trame/web build
# curl: Coolify checks the container's health with it before switching to a new release.
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/* && chown -R node:node /app
# Coolify passes the commit it builds as SOURCE_COMMIT: /health answers it.
ARG SOURCE_COMMIT=dev
ENV NODE_ENV=production APP_VERSION=$SOURCE_COMMIT PORT=3000 NODE_OPTIONS=
USER node
EXPOSE 3000
# /health never touches the database (REGLES §2).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/health || exit 1
CMD ["node", "scripts/start.mjs"]
