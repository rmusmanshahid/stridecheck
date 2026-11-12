import bcrypt from "bcryptjs";
import type { RequestHandler } from "express";
import { z } from "zod";
import { getConfig } from "../lib/config.ts";
import { prisma } from "../lib/db.ts";
import { HttpError, parseWith } from "../lib/errors.ts";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionCookieOptions,
  signSession,
} from "../lib/session.ts";
import { sessionOf } from "../middleware/auth.ts";

const loginBody = z.strictObject({
  email: z.email(),
  password: z.string().min(1),
});

// A cost-12 bcrypt hash of random bytes nobody knows. Comparing against it when
// the email is unknown makes that case take as long as a wrong password.
const DUMMY_HASH = "$2b$12$gLUc9fALw/yKzpYZ6QL6.Oi6PfIUFcvIQl0K8ZA9dZ9YkNCziq3BC";

const GENERIC_LOGIN_FAILURE = "Invalid email or password";

// POST /auth/login
export const login: RequestHandler = async (req, res) => {
  const { email, password } = parseWith(loginBody, req.body);
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true, displayName: true, passwordHash: true },
  });
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordMatches) {
    throw new HttpError(401, "INVALID_CREDENTIALS", GENERIC_LOGIN_FAILURE);
  }

  const token = await signSession({ userId: user.id, role: user.role }, getConfig().jwtSecret);
  res.cookie(SESSION_COOKIE, token, {
    ...sessionCookieOptions,
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
  res.json({ id: user.id, role: user.role, displayName: user.displayName });
};

// POST /auth/logout. Public on purpose: always clears the cookie, valid
// session or not.
export const logout: RequestHandler = (_req, res) => {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
  res.status(204).end();
};

// GET /auth/me. Behind requireAuth; 401 if the user no longer exists.
export const me: RequestHandler = async (_req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: sessionOf(res).userId },
    select: { id: true, role: true, displayName: true },
  });
  if (!user) {
    throw new HttpError(401, "UNAUTHENTICATED", "Not signed in");
  }
  res.json(user);
};
