# Web image. Build from the repo root so pnpm can resolve @stridecheck/shared:
#   docker build -f apps/web/Dockerfile --build-arg API_INTERNAL_URL=http://api.railway.internal:3001 .
# API_INTERNAL_URL is the only build argument: Next.js fixes the /api rewrite target
# when it builds, so setting it only at runtime has no effect.

FROM node:26-slim AS base
WORKDIR /app
# No anonymous usage data sent to Vercel, at build or at runtime.
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
# Node 26 ships without Corepack: install the pnpm version pinned in package.json.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
# The build needs the dev tooling; the runtime stage copies only the standalone output.
RUN pnpm install --frozen-lockfile --filter @stridecheck/web...
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG API_INTERNAL_URL
# public/ is created if missing so the runtime COPY works whether or not the app has one.
RUN pnpm --filter @stridecheck/web build && mkdir -p apps/web/public

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3000
# The standalone server listens on HOSTNAME; 0.0.0.0 makes it reachable from outside the container.
ENV HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
