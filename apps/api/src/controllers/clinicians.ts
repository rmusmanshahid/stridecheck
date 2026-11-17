import type { RequestHandler } from "express";
import { sessionOf } from "../middleware/auth.ts";
import { listAssignedPatients } from "../services/patient-list.ts";

// GET /clinicians/me/patients: the signed-in clinician's patients, sorted by concern.
export const listMyPatients: RequestHandler = async (_req, res) => {
  res.json(await listAssignedPatients(sessionOf(res).userId));
};
