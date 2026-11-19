import { Router } from "express";
import { getFhirQuestionnaire, getFhirQuestionnaireResponse } from "../controllers/fhir.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1/fhir. Clinicians only. No FHIR search or _format
// parameters: neither route takes a query string.
export function fhirRouter(): Router {
  const router = Router();
  const clinicianOnly = [requireAuth, requireRole("CLINICIAN")];
  router.get("/Questionnaire/:code", ...clinicianOnly, noQuery, getFhirQuestionnaire);
  router.get("/QuestionnaireResponse/:responseId", ...clinicianOnly, noQuery, getFhirQuestionnaireResponse);
  return router;
}
