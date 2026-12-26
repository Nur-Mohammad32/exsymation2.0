# Alpine for smaller production image.
# Base image bundles npm 10.x with cross-spawn 7.0.6 (CVE-2026-137199).
# Pin a patched npm release (no vulnerable cross-spawn) in both stages.
ARG NPM_VERSION=12.2.3

# Stage 1: resolve + install prod-only deps from the committed lockfile.
FROM node:22-alpine AS deps
ARG NPM_VERSION
RUN npm install -g --no-audit --no-fund npm@${NPM_VERSION}

WORKDIR /app

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# Stage 2: lean runtime — prod deps + source only, non-root.
FROM node:22-alpine AS runner
ARG NPM_VERSION
RUN npm install -g --no-audit --no-fund npm@${NPM_VERSION}

WORKDIR /app
ENV NODE_ENV=production

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node server/package.json server/server.js ./
COPY --chown=node:node server/src ./src

USER node

# Only port the app listens on.
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/ || exit 1

CMD ["npm", "start"]
