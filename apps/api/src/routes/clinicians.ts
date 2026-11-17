import { Router } from "express";
import { listMyPatients } from "../controllers/clinicians.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1/clinicians. Clinicians only.
export function cliniciansRouter(): Router {
  const router = Router();
  router.get("/me/patients", requireAuth, requireRole("CLINICIAN"), noQuery, listMyPatients);
  return router;
}
