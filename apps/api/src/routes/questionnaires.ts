import { Router } from "express";
import { getActiveQuestionnaire } from "../controllers/questionnaires.ts";
import { requireAuth } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1/questionnaires. Any signed-in user.
export function questionnairesRouter(): Router {
  const router = Router();
  router.get("/:code", requireAuth, noQuery, getActiveQuestionnaire);
  return router;
}
