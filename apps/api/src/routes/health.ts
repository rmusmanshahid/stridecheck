import { Router } from "express";
import { health } from "../controllers/health.ts";

// Mounted at /api/v1.
export function healthRouter(): Router {
  const router = Router();
  router.get("/health", health);
  return router;
}
