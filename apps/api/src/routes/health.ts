import { Router } from "express";
import { health } from "../controllers/health.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1.
export function healthRouter(): Router {
  const router = Router();
  router.get("/health", noQuery, health);
  return router;
}
