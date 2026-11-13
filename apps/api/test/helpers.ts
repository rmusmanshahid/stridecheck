import bcrypt from "bcryptjs";
import type { Express } from "express";
import request from "supertest";
import type { Role } from "../src/generated/prisma/enums.ts";
import { prisma } from "../src/lib/db.ts";
import { SESSION_COOKIE } from "../src/lib/session.ts";
import { isTestDatabaseName } from "./test-database.ts";

// Every table in the schema. Call resetDatabase() in each test file's
// beforeAll so files never see each other's rows (files run one at a time).
const TABLES = [
  "Alert",
  "AlertRule",
  "AuditLog",
  "ExercisePlan",
  "Response",
  "Questionnaire",
  "PatientProfile",
  "User",
];

export async function resetDatabase(): Promise<void> {
  const [row] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!row || !isTestDatabaseName(row.name)) {
    throw new Error("Refusing to reset: the connected database does not end in _test");
  }
  const list = TABLES.map((table) => `"${table}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}

export type TestUser = { id: string; email: string; password: string; role: Role };

// Creates a user with a synthetic identity; returns the plain password for login.
export async function createUser(
  overrides: { email?: string; password?: string; role?: Role; displayName?: string } = {},
): Promise<TestUser> {
  const email = overrides.email ?? "dr.test@example.test";
  const password = overrides.password ?? "test-password-1";
  const role = overrides.role ?? "CLINICIAN";
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role,
      displayName: overrides.displayName ?? "Dr Test User",
    },
    select: { id: true },
  });
  return { id: user.id, email, password, role };
}

// Logs in and returns the cookie header value ("sc_session=...") to send on
// later requests. Fails the test if the login does not succeed.
export async function loginAs(app: Express, email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed with status ${res.status}`);
  }
  const cookie = setCookies(res.headers).find((value) => value.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) {
    throw new Error("Login response did not set the session cookie");
  }
  return cookie.split(";")[0]!;
}

// The Set-Cookie headers of a response, as an array (empty if none).
export function setCookies(headers: Record<string, unknown>): string[] {
  const value = headers["set-cookie"];
  if (Array.isArray(value)) return value.map(String);
  return typeof value === "string" ? [value] : [];
}
