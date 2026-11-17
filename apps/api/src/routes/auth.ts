import { Router } from "express";
import { login, logout, me } from "../controllers/auth.ts";
import { requireAuth } from "../middleware/auth.ts";
import { noQuery } from "../middleware/no-query.ts";
import { createLoginLimiter } from "../middleware/rate-limit.ts";

// Mounted at /api/v1/auth. On login, noQuery runs before the limiter so a
// rejected query string is not counted as a failed login (as with bad JSON).
export function authRouter(): Router {
  const router = Router();
  router.post("/login", noQuery, createLoginLimiter(), login);
  router.post("/logout", noQuery, logout);
  router.get("/me", requireAuth, noQuery, me);
  return router;
}
