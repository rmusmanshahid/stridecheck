import { Router } from "express";
import { getMyProfile, listMyResponses, submitResponse } from "../controllers/patients.ts";
import type { Notifier } from "../lib/notifier.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1/patients. The /me routes are for the signed-in patient.
// GET /me/responses validates its own query (from, to); the others take none.
export function patientsRouter({ notifier }: { notifier: Notifier }): Router {
  const router = Router();
  const patientOnly = [requireAuth, requireRole("PATIENT")];
  router.get("/me", ...patientOnly, noQuery, getMyProfile);
  router.get("/me/responses", ...patientOnly, listMyResponses);
  router.post("/me/responses", ...patientOnly, noQuery, submitResponse(notifier));
  return router;
}
