import type { RequestHandler } from "express";
import { sessionIfAny } from "./auth.ts";
import { logger } from "../lib/logger.ts";

// One access-log line per answered request: method, path (no query string),
// status, duration and the user id when signed in. Nothing from headers or
// bodies. Register it before express.json() so body-parse failures are logged.
export const requestLogger: RequestHandler = (req, res, next) => {
  const started = performance.now();
  res.on("finish", () => {
    const userId = sessionIfAny(res)?.userId;
    logger.info("request", {
      method: req.method,
      path: req.originalUrl.split("?")[0] ?? "",
      status: res.statusCode,
      durationMs: Math.round(performance.now() - started),
      ...(userId ? { userId } : {}),
    });
  });
  next();
};
