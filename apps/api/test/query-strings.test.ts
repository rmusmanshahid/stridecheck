import type { Express } from "express";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";
import { createCheckInSetup, loginAs, resetDatabase } from "./helpers.ts";

// SPEC §6: every query string is validated and unknown fields are rejected.
// Each route that takes no query string must answer `?x=1` with 400 in the
// standard error shape, naming `x`. The requests are otherwise valid (signed
// in where needed, with a valid body), so the 400 can only come from the query.

type Route = { method: "get" | "post"; path: string; signedIn: boolean; body?: object };

const ROUTES: Route[] = [
  { method: "get", path: "/api/v1/health", signedIn: false },
  {
    method: "post",
    path: "/api/v1/auth/login",
    signedIn: false,
    body: { email: "patient.checkin@example.test", password: "test-password-1" },
  },
  { method: "post", path: "/api/v1/auth/logout", signedIn: true },
  { method: "get", path: "/api/v1/auth/me", signedIn: true },
  { method: "get", path: "/api/v1/questionnaires/daily-rehab-checkin", signedIn: true },
  { method: "get", path: "/api/v1/patients/me", signedIn: true },
  {
    method: "post",
    path: "/api/v1/patients/me/responses",
    signedIn: true,
    body: { pain: 4, fatigue: 3, mobility: 2, exercises: ["heel-slides"] },
  },
];

let app: Express;
let patientCookie: string;

beforeAll(async () => {
  await resetDatabase();
  const setup = await createCheckInSetup();
  app = createApp({ notifier: { notify: vi.fn().mockResolvedValue(undefined) } });
  patientCookie = await loginAs(app, setup.patient.email, setup.patient.password);
});

describe("routes that take no query string", () => {
  it.each(ROUTES)("$method $path?x=1 returns 400 naming x", async ({ method, path, signedIn, body }) => {
    let req = request(app)[method](`${path}?x=1`);
    if (signedIn) req = req.set("Cookie", patientCookie);
    const res = await (body ? req.send(body) : req);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ field: "x", message: "Unknown field" }],
      },
    });
  });

  it("saved no check-in along the way", async () => {
    expect(await prisma.response.count()).toBe(0);
  });
});
