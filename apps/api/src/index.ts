import { createApp } from "./app.ts";
import { getConfig } from "./lib/config.ts";
import { errorFields, logger } from "./lib/logger.ts";

// Server entry point (`node src/index.ts`). Import createApp from ./app.ts
// instead of this file to get the app without starting a server.
const { port } = getConfig();

createApp().listen(port, (error?: Error) => {
  if (error) {
    logger.error("API failed to start", errorFields(error));
    process.exit(1);
  }
  logger.info("API listening", { port });
});
