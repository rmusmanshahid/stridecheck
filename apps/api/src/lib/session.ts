import type { CookieOptions } from "express";
import { jwtVerify, SignJWT } from "jose";
import { Role } from "../generated/prisma/enums.ts";

export const SESSION_COOKIE = "sc_session";
export const SESSION_TTL_SECONDS = 60 * 60;

const ALGORITHM = "HS256";

export type Session = { userId: string; role: Role };

// Used to set the cookie (with maxAge added) and to clear it, so a logout
// always matches the cookie that login set.
export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
};

function key(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(session: Session, secret: string): Promise<string> {
  return new SignJWT({ role: session.role })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(session.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key(secret));
}

const ROLES: readonly string[] = Object.values(Role);

function isRole(value: unknown): value is Role {
  return typeof value === "string" && ROLES.includes(value);
}

// Returns null for anything that is not a valid, unexpired HS256 token with a
// subject and a known role.
export async function verifySession(token: string, secret: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: [ALGORITHM] });
    if (typeof payload.sub !== "string" || !isRole(payload["role"])) return null;
    return { userId: payload.sub, role: payload["role"] };
  } catch {
    return null;
  }
}
