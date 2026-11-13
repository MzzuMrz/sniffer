# syntax=docker/dockerfile:1.7
#
# Threadline API, module workers and watch service: one image, three commands (ADR 0025).
# Build from the repository root, so web/js (the demo's data.js and the mock it mirrors) is in the
# context:   docker build -f api/Dockerfile -t threadline-api .
# The context is a whitelist (api/Dockerfile.dockerignore): no .env, no tests, no fixtures.
#
#   API:      docker run -p 8080:8080 threadline-api                    (node dist/main.js)
#   workers:  docker run threadline-api dist/worker.js
#   watcher:  docker run threadline-api dist/watcher.js
#
# Runs as any UID (OpenShift's restricted SCC assigns one): every file is owned by root and only
# readable, nothing is written to disk, and the ports are above 1024.

ARG NODE_IMAGE=node:22.21.1-bookworm-slim
ARG RUNTIME_IMAGE=gcr.io/distroless/nodejs22-debian12:nonroot

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm CI=true
RUN corepack enable
WORKDIR /src/api

# Every dependency, for the build.
FROM base AS deps
COPY api/package.json api/pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY api/tsconfig.json api/tsconfig.build.json ./
COPY api/src ./src
RUN pnpm build

# Production dependencies only: no TypeScript, no test runner, no linters, no browsers.
FROM base AS prod-deps
COPY api/package.json api/pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod --ignore-scripts

# The tree the runtime gets, read-only for whatever UID runs it.
FROM base AS assemble
WORKDIR /app
COPY --from=prod-deps /src/api/node_modules api/node_modules
COPY --from=build /src/api/dist api/dist
COPY api/package.json api/package.json
COPY api/drizzle api/drizzle
COPY api/openapi/openapi.json api/openapi/openapi.json
COPY web/js/data.js web/js/mock-api.js web/js/
RUN rm -rf api/dist/e2e api/dist/phase1-report.js api/dist/phase2-report.js api/dist/phase3-report.js api/dist/load-test.js \
  && chown -R 0:0 /app && chmod -R a+rX,go-w /app

FROM ${RUNTIME_IMAGE} AS runtime
LABEL org.opencontainers.image.title="threadline-api" \
      org.opencontainers.image.description="Threadline API, module workers and watch service" \
      org.opencontainers.image.source="https://github.com/akathiago/threadline"
COPY --from=assemble /app /app
WORKDIR /app/api
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    METRICS_PORT=9464 \
    WATCH_PORT=8088 \
    WEB_JS_DIR=/app/web/js \
    LOG_FORMAT=json
EXPOSE 8080 8088 9464
USER 65532:0
CMD ["dist/main.js"]
