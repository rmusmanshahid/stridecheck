import { rateLimit, type RateLimitRequestHandler } from "express-rate-limit";
import { sendError } from "../lib/errors.ts";

// A factory, not a shared instance: each createApp() gets its own counter, so
// tests that build a fresh app start from zero.
// Counts failed attempts only: any response with status 400 or above.
export function createLoginLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      sendError(res, 429, "RATE_LIMITED", "Too many failed login attempts. Try again later.");
    },
  });
}
