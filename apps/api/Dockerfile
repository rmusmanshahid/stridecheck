# API image. Build from the repo root so pnpm can resolve @stridecheck/shared:
#   docker build -f apps/api/Dockerfile .
# No build arguments: DATABASE_URL, JWT_SECRET and the AWS values are runtime variables only.

FROM node:26-slim AS base
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Node 26 ships without Corepack: install the pnpm version pinned in package.json.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
# Production dependencies only. The approved install scripts run, so the API's
# postinstall generates the Prisma client into src/generated (it is not in git).
RUN pnpm install --frozen-lockfile --prod --filter @stridecheck/api...
COPY packages/shared/src packages/shared/src
COPY apps/api/src apps/api/src

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3001
# Files stay owned by root; the server runs as the unprivileged node user.
COPY --from=build /app /app
USER node
WORKDIR /app/apps/api
EXPOSE 3001
# Apply pending migrations, then replace the shell with the server.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node src/index.ts"]
