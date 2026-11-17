import { Router } from "express";
import {
  getMyProfile,
  getPatient,
  listMyResponses,
  listPatientAlertsHandler,
  listPatientResponses,
  submitResponse,
} from "../controllers/patients.ts";
import type { Notifier } from "../lib/notifier.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1/patients. The /me routes are for the signed-in patient;
// the /:id routes are for the clinician the patient is assigned to. The /me
// routes come first, so "me" is never read as an id. The routes that take a
// query string (responses: from, to; alerts: status) validate their own.
export function patientsRouter({ notifier }: { notifier: Notifier }): Router {
  const router = Router();
  const patientOnly = [requireAuth, requireRole("PATIENT")];
  const clinicianOnly = [requireAuth, requireRole("CLINICIAN")];
  router.get("/me", ...patientOnly, noQuery, getMyProfile);
  router.get("/me/responses", ...patientOnly, listMyResponses);
  router.post("/me/responses", ...patientOnly, noQuery, submitResponse(notifier));
  router.get("/:id", ...clinicianOnly, noQuery, getPatient);
  router.get("/:id/responses", ...clinicianOnly, listPatientResponses);
  router.get("/:id/alerts", ...clinicianOnly, listPatientAlertsHandler);
  return router;
}
