import { createApp } from "./app.ts";
import { getConfig } from "./lib/config.ts";
import { prisma } from "./lib/db.ts";
import { errorFields, logger } from "./lib/logger.ts";

// Server entry point (`node src/index.ts`). Import createApp from ./app.ts
// instead of this file to get the app without starting a server.
const { port } = getConfig();

const server = createApp().listen(port, (error?: Error) => {
  if (error) {
    logger.error("API failed to start", errorFields(error));
    process.exit(1);
  }
  logger.info("API listening", { port });
});

// Graceful shutdown. In the container this process is PID 1, which ignores
// SIGTERM unless it installs a handler, so `docker stop` and Railway redeploys
// would otherwise kill it mid-request.
const FORCED_EXIT_AFTER_MS = 10_000;
let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`API shutting down (${signal})`);

  // If in-flight requests have not finished by then, exit anyway.
  setTimeout(() => {
    logger.error("API shutdown timed out; forcing exit");
    process.exit(1);
  }, FORCED_EXIT_AFTER_MS).unref();

  // Stops accepting connections, closes idle keep-alive ones, and calls back
  // once every in-flight request has finished.
  server.close(async (closeError) => {
    if (closeError) logger.error("API server close failed", errorFields(closeError));
    try {
      await prisma.$disconnect();
    } catch (disconnectError) {
      logger.error("Prisma disconnect failed", errorFields(disconnectError));
    }
    process.exit(closeError ? 1 : 0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
