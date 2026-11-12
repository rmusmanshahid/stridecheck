import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { getConfig } from "./lib/config.ts";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.ts";
import { requestLogger } from "./middleware/request-logger.ts";
import { authRouter } from "./routes/auth.ts";
import { healthRouter } from "./routes/health.ts";

// Builds the app without listening, so tests can import it. Throws if the
// configuration is invalid (for example a short JWT_SECRET).
export function createApp(): Express {
  const config = getConfig();
  const app = express();

  // Number of proxies in front of the API whose X-Forwarded-For is trusted;
  // 0 locally. The rate limiter keys on the resulting req.ip.
  app.set("trust proxy", config.trustProxyHops);

  app.use(helmet());
  // Production is same-origin through the web app's proxy: no CORS there.
  if (!config.isProduction) {
    app.use(cors({ origin: config.webOrigin, credentials: true }));
  }
  app.use(requestLogger);
  app.use(express.json());

  app.use("/api/v1", healthRouter());
  app.use("/api/v1/auth", authRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
