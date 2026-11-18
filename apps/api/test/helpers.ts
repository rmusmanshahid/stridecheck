import { DAILY_REHAB_CHECKIN, totalScore } from "@stridecheck/shared";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import request from "supertest";
import type { Prisma } from "../src/generated/prisma/client.ts";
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

// The exercise plan given to the check-in test patient.
export const TEST_PLAN = [
  { id: "heel-slides", name: "Heel slides", targetPerDay: 3 },
  { id: "quad-sets", name: "Quad sets", targetPerDay: 3 },
  { id: "straight-leg-raises", name: "Straight leg raises", targetPerDay: 2 },
];

export type CheckInSetup = {
  patient: TestUser;
  clinician: TestUser;
  patientProfileId: string;
  patientRef: string;
  questionnaireId: string;
  ruleIds: { severeItem: string; worsening: string };
};

// What a check-in needs: the active v1 questionnaire from the shared constant,
// the two alert rules with the seeded parameters, a clinician, and one patient
// (SC-T001) assigned to them with a three-exercise plan. Synthetic people only.
export async function createCheckInSetup(): Promise<CheckInSetup> {
  const questionnaire = await prisma.questionnaire.create({
    data: {
      code: DAILY_REHAB_CHECKIN.code,
      version: DAILY_REHAB_CHECKIN.version,
      title: DAILY_REHAB_CHECKIN.title,
      items: DAILY_REHAB_CHECKIN.items,
      isActive: true,
    },
  });
  const severeItem = await prisma.alertRule.create({
    data: { questionnaireId: questionnaire.id, code: "SEVERE_ITEM", params: { threshold: 8 } },
  });
  const worsening = await prisma.alertRule.create({
    data: { questionnaireId: questionnaire.id, code: "WORSENING", params: { delta: 5, window: 7, minPrior: 3 } },
  });
  const clinician = await createUser({ email: "dr.checkin@example.test", role: "CLINICIAN" });
  const patient = await createUser({
    email: "patient.checkin@example.test",
    role: "PATIENT",
    displayName: "Test Patient Checkin",
  });
  const profile = await prisma.patientProfile.create({
    data: {
      userId: patient.id,
      clinicianUserId: clinician.id,
      pathway: "Test pathway",
      patientRef: "SC-T001",
      startedAt: new Date("2026-01-01T09:00:00Z"),
      exercisePlan: { create: { items: TEST_PLAN } },
    },
  });
  return {
    patient,
    clinician,
    patientProfileId: profile.id,
    patientRef: profile.patientRef,
    questionnaireId: questionnaire.id,
    ruleIds: { severeItem: severeItem.id, worsening: worsening.id },
  };
}

// A check-in on `date` ("YYYY-MM-DD"), for building history. Returns its id.
export async function createResponse(
  target: Pick<CheckInSetup, "patientProfileId" | "questionnaireId">,
  date: string,
  scores: { pain: number; fatigue: number; mobility: number },
): Promise<string> {
  const answers: Prisma.InputJsonObject = { ...scores, exercises: [] };
  const response = await prisma.response.create({
    data: {
      patientProfileId: target.patientProfileId,
      questionnaireId: target.questionnaireId,
      submittedAt: new Date(`${date}T11:00:00Z`),
      checkInDate: new Date(`${date}T00:00:00Z`),
      answers,
      totalScore: totalScore({ ...scores, exercises: [] }),
    },
    select: { id: true },
  });
  return response.id;
}

// Not a bcrypt hash, so these accounts can never sign in. Patients that only
// need to exist (in a clinician's list) skip the cost-12 hashing.
const NO_SIGN_IN = "!cannot-sign-in";

// A patient assigned to `clinicianUserId`, with a synthetic identity derived
// from the reference. Returns the profile id.
export async function createPatient(options: { clinicianUserId: string; patientRef: string }): Promise<string> {
  const { clinicianUserId, patientRef } = options;
  const user = await prisma.user.create({
    data: {
      email: `${patientRef.toLowerCase()}@example.test`,
      passwordHash: NO_SIGN_IN,
      role: "PATIENT",
      displayName: `Test Patient ${patientRef}`,
    },
    select: { id: true },
  });
  const profile = await prisma.patientProfile.create({
    data: {
      userId: user.id,
      clinicianUserId,
      pathway: "Test pathway",
      patientRef,
      startedAt: new Date("2026-01-01T09:00:00Z"),
    },
    select: { id: true },
  });
  return profile.id;
}

// An alert on a response. Returns its id.
export async function createAlert(options: {
  patientProfileId: string;
  responseId: string;
  ruleId: string;
  status?: "OPEN" | "ACKNOWLEDGED";
}): Promise<string> {
  const alert = await prisma.alert.create({
    data: {
      patientProfileId: options.patientProfileId,
      responseId: options.responseId,
      ruleId: options.ruleId,
      status: options.status ?? "OPEN",
      ...(options.status === "ACKNOWLEDGED" ? { acknowledgedAt: new Date() } : {}),
    },
    select: { id: true },
  });
  return alert.id;
}

// "YYYY-MM-DD" plus or minus whole days, as calendar arithmetic.
export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}
