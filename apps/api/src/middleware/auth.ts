import { parseCookie } from "cookie";
import type { RequestHandler, Response } from "express";
import { getConfig } from "../lib/config.ts";
import { HttpError } from "../lib/errors.ts";
import type { Role } from "../generated/prisma/enums.ts";
import { SESSION_COOKIE, type Session, verifySession } from "../lib/session.ts";

const SESSION_LOCAL = "session";

// 401 unless the request carries a valid session cookie. Express 5 passes the
// thrown error to the error handler.
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = parseCookie(req.headers.cookie ?? "")[SESSION_COOKIE];
  const session = token ? await verifySession(token, getConfig().jwtSecret) : null;
  if (!session) {
    throw new HttpError(401, "UNAUTHENTICATED", "Not signed in");
  }
  res.locals[SESSION_LOCAL] = session;
  next();
};

// The session set by requireAuth, if this request passed through it.
export function sessionIfAny(res: Response): Session | undefined {
  return res.locals[SESSION_LOCAL] as Session | undefined;
}

// The session set by requireAuth. Only call this in handlers behind it.
export function sessionOf(res: Response): Session {
  const session = sessionIfAny(res);
  if (!session) {
    throw new Error("sessionOf() called without requireAuth");
  }
  return session;
}

// 403 unless the signed-in user has one of the roles. Use after requireAuth.
export function requireRole(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(sessionOf(res).role)) {
      throw new HttpError(403, "FORBIDDEN", "Not allowed");
    }
    next();
  };
}
