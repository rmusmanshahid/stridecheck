import { Router } from "express";
import { acknowledge } from "../controllers/alerts.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1/alerts. Clinicians only.
export function alertsRouter(): Router {
  const router = Router();
  router.post("/:id/acknowledge", requireAuth, requireRole("CLINICIAN"), noQuery, acknowledge);
  return router;
}
