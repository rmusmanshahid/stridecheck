import { Router } from "express";
import { login, logout, me } from "../controllers/auth.ts";
import { requireAuth } from "../middleware/auth.ts";
import { createLoginLimiter } from "../middleware/rate-limit.ts";

// Mounted at /api/v1/auth.
export function authRouter(): Router {
  const router = Router();
  router.post("/login", createLoginLimiter(), login);
  router.post("/logout", logout);
  router.get("/me", requireAuth, me);
  return router;
}
