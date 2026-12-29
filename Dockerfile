# syntax=docker/dockerfile:1

ARG NODE_VERSION=26
ARG PNPM_VERSION=11.18.0

# ---- build: install, test-free build of shared, web and server ----
FROM node:${NODE_VERSION}-slim AS build
ARG PNPM_VERSION
# Toolchain in case better-sqlite3 has no prebuilt binary for this platform.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /repo

# Install dependencies first so this layer is cached across source changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @grocry/web build \
  && pnpm --filter @grocry/server build \
  && pnpm --filter @grocry/server deploy --prod --legacy /out/server

# ---- runtime: Node, server bundle, production deps and the static web build ----
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data \
    STATIC_DIR=/app/public
WORKDIR /app

COPY --from=build --chown=node:node /out/server ./
COPY --from=build --chown=node:node /repo/apps/web/build ./public
RUN mkdir -p /data && chown node:node /data

USER node
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["node", "dist/main.js"]
