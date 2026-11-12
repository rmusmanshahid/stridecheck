import type { RequestHandler } from "express";
import { prisma } from "../lib/db.ts";
import { errorFields, logger } from "../lib/logger.ts";

// GET /health: 200 when the database answers, 503 otherwise.
export const health: RequestHandler = async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", db: "ok" });
  } catch (error) {
    logger.error("health check: database unreachable", errorFields(error));
    res.status(503).json({ status: "error", db: "down" });
  }
};
