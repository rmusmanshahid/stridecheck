import type { Express } from "express";
import { SignJWT } from "jose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { getConfig } from "../src/lib/config.ts";
import { prisma } from "../src/lib/db.ts";
import { createUser, loginAs, resetDatabase, setCookies, type TestUser } from "./helpers.ts";

const LOGIN = "/api/v1/auth/login";
const LOGOUT = "/api/v1/auth/logout";
const ME = "/api/v1/auth/me";

const INVALID_CREDENTIALS = {
  error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password", details: [] },
};
const UNAUTHENTICATED = {
  error: { code: "UNAUTHENTICATED", message: "Not signed in", details: [] },
};

// Attribute names lowercased, so "HttpOnly" and "httponly" compare equal.
function cookieAttributes(setCookie: string): Map<string, string> {
  const [, ...parts] = setCookie.split(";").map((part) => part.trim());
  return new Map(
    parts.map((part) => {
      const [name = "", ...rest] = part.split("=");
      return [name.toLowerCase(), rest.join("=")];
    }),
  );
}

function sessionCookieOf(res: request.Response): string | undefined {
  return setCookies(res.headers).find((value) => value.startsWith("sc_session="));
}

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

let clinician: TestUser;
// A fresh app per test, so each test starts with its own login limiter count.
let app: Express;

beforeAll(async () => {
  await resetDatabase();
  clinician = await createUser({ email: "dr.auth@example.test", role: "CLINICIAN" });
});

beforeEach(() => {
  app = createApp();
});

describe("POST /auth/login (SPEC §8 test 5)", () => {
  it("signs in with the right password and sets the session cookie", async () => {
    const res = await request(app)
      .post(LOGIN)
      .send({ email: clinician.email, password: clinician.password });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: clinician.id, role: "CLINICIAN", displayName: "Dr Test User" });

    const cookie = sessionCookieOf(res);
    expect(cookie).toBeDefined();
    const attributes = cookieAttributes(cookie!);
    expect(attributes.has("httponly")).toBe(true);
    expect(attributes.has("secure")).toBe(true);
    expect(attributes.get("samesite")).toBe("Lax");
    expect(attributes.get("path")).toBe("/");
    expect(attributes.get("max-age")).toBe("3600");

    const me = await request(app).get(ME).set("Cookie", cookie!.split(";")[0]!);
    expect(me.status).toBe(200);
    expect(me.body.id).toBe(clinician.id);
  });

  it("rejects a wrong password with 401 and the generic message, without a cookie", async () => {
    const res = await request(app)
      .post(LOGIN)
      .send({ email: clinician.email, password: "not-the-password" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual(INVALID_CREDENTIALS);
    expect(sessionCookieOf(res)).toBeUndefined();
  });

  it("rejects an unknown email with the same 401 body as a wrong password", async () => {
    const res = await request(app)
      .post(LOGIN)
      .send({ email: "nobody@example.test", password: clinician.password });

    expect(res.status).toBe(401);
    expect(res.body).toEqual(INVALID_CREDENTIALS);
    expect(sessionCookieOf(res)).toBeUndefined();
  });

  it("answers the sixth failed attempt in the window with 429 RATE_LIMITED", async () => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await request(app)
        .post(LOGIN)
        .send({ email: clinician.email, password: "not-the-password" });
      expect(res.status, `attempt ${attempt}`).toBe(401);
    }

    const sixth = await request(app)
      .post(LOGIN)
      .send({ email: clinician.email, password: "not-the-password" });
    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual({
      error: {
        code: "RATE_LIMITED",
        message: "Too many failed login attempts. Try again later.",
        details: [],
      },
    });
  });

  it("does not count successful logins towards the limit", async () => {
    for (let attempt = 1; attempt <= 6; attempt++) {
      const res = await request(app)
        .post(LOGIN)
        .send({ email: clinician.email, password: clinician.password });
      expect(res.status, `login ${attempt}`).toBe(200);
    }
  });
});

describe("GET /auth/me", () => {
  it("returns 401 without a cookie (SPEC §8 test 9)", async () => {
    const res = await request(app).get(ME);

    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTHENTICATED);
  });

  it("returns 401 for a token whose payload was changed after signing", async () => {
    const cookie = await loginAs(app, clinician.email, clinician.password);
    const [header, payload, signature] = cookie.slice("sc_session=".length).split(".");
    const claims = JSON.parse(Buffer.from(payload!, "base64url").toString()) as object;
    const tampered = [header, base64url({ ...claims, role: "PATIENT" }), signature].join(".");

    const res = await request(app).get(ME).set("Cookie", `sc_session=${tampered}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTHENTICATED);
  });

  it("returns 401 for a token signed with HS512, even with the right secret", async () => {
    const token = await new SignJWT({ role: "CLINICIAN" })
      .setProtectedHeader({ alg: "HS512" })
      .setSubject(clinician.id)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(getConfig().jwtSecret));

    const res = await request(app).get(ME).set("Cookie", `sc_session=${token}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTHENTICATED);
  });

  it('returns 401 for an unsigned token (alg "none")', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = [
      base64url({ alg: "none", typ: "JWT" }),
      base64url({ sub: clinician.id, role: "CLINICIAN", iat: now, exp: now + 3600 }),
      "",
    ].join(".");

    const res = await request(app).get(ME).set("Cookie", `sc_session=${token}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTHENTICATED);
  });

  it("returns 401 when the signed-in user no longer exists", async () => {
    const gone = await createUser({ email: "dr.gone@example.test" });
    const cookie = await loginAs(app, gone.email, gone.password);
    await prisma.user.delete({ where: { id: gone.id } });

    const res = await request(app).get(ME).set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTHENTICATED);
  });
});

describe("POST /auth/logout", () => {
  it("returns 204 and clears the cookie with the options it was set with", async () => {
    const cookie = await loginAs(app, clinician.email, clinician.password);

    const res = await request(app).post(LOGOUT).set("Cookie", cookie);

    expect(res.status).toBe(204);
    const cleared = sessionCookieOf(res);
    expect(cleared).toBeDefined();
    expect(cleared!.split(";")[0]).toBe("sc_session=");
    const attributes = cookieAttributes(cleared!);
    expect(new Date(attributes.get("expires")!).getTime()).toBeLessThan(Date.now());
    expect(attributes.has("httponly")).toBe(true);
    expect(attributes.has("secure")).toBe(true);
    expect(attributes.get("samesite")).toBe("Lax");
    expect(attributes.get("path")).toBe("/");
  });

  it("returns 204 and clears the cookie without a session too", async () => {
    const res = await request(app).post(LOGOUT);

    expect(res.status).toBe(204);
    expect(sessionCookieOf(res)?.split(";")[0]).toBe("sc_session=");
  });
});
