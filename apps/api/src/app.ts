import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { getConfig } from "./lib/config.ts";
import { type Notifier, createNotifier } from "./lib/notifier.ts";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.ts";
import { requestLogger } from "./middleware/request-logger.ts";
import { alertsRouter } from "./routes/alerts.ts";
import { authRouter } from "./routes/auth.ts";
import { cliniciansRouter } from "./routes/clinicians.ts";
import { docsRouter } from "./routes/docs.ts";
import { fhirRouter } from "./routes/fhir.ts";
import { healthRouter } from "./routes/health.ts";
import { patientsRouter } from "./routes/patients.ts";
import { questionnairesRouter } from "./routes/questionnaires.ts";

export type CreateAppOptions = {
  // Defaults to SNS in production and the console elsewhere; tests pass a mock.
  notifier?: Notifier;
};

// Builds the app without listening, so tests can import it. Throws if the
// configuration is invalid (for example a short JWT_SECRET).
export function createApp(options: CreateAppOptions = {}): Express {
  const config = getConfig();
  const notifier = options.notifier ?? createNotifier(config);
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
  app.use("/api/v1/questionnaires", questionnairesRouter());
  app.use("/api/v1/patients", patientsRouter({ notifier }));
  app.use("/api/v1/clinicians", cliniciansRouter());
  app.use("/api/v1/alerts", alertsRouter());
  app.use("/api/v1/fhir", fhirRouter());
  app.use("/api/v1", docsRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
