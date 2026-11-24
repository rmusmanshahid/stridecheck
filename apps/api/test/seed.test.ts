import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import {
  DAILY_REHAB_CHECKIN,
  DEMO_CLINICIANS,
  DEMO_PASSWORD,
  checkInDate,
  evaluateSevereItem,
  evaluateWorsening,
  totalScore,
} from "@stridecheck/shared";
import type { ResponseAnswers, SevereItemParams, WorseningParams } from "@stridecheck/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/db.ts";
import { resetDatabase } from "./helpers.ts";
import { testDatabaseUrl } from "./test-database.ts";

// The seed is what the demo, the browser tests (S2.7, S3.5) and the live site
// start from, so its shape is checked here: run it twice against the test
// database, the way `pnpm seed` runs it, then read back what it wrote. The
// counts, references and alerts are written out here; the accounts are checked
// against the shared DEMO_CLINICIANS list the login page also shows (U0.1).

const apiDir = fileURLToPath(new URL("..", import.meta.url));
const today = checkInDate(new Date());

function runSeed(): string {
  return execFileSync(process.execPath, ["prisma/seed.ts"], {
    cwd: apiDir,
    env: { ...process.env, DATABASE_URL: testDatabaseUrl(), NODE_ENV: "test" },
    encoding: "utf8",
  });
}

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const answersOf = (json: unknown) => json as ResponseAnswers;

const ALL_REFS = Array.from({ length: 15 }, (_, index) => `SC-${String(index + 1).padStart(4, "0")}`);
// Each clinician's first patient: today is left free for them.
const FREE_TODAY = ["SC-0001", "SC-0006", "SC-0011"];

describe("seed", () => {
  let outputs: string[] = [];

  beforeAll(async () => {
    await resetDatabase();
    // Twice: the second run must wipe and reinsert without hitting a unique constraint.
    outputs = [runSeed(), runSeed()];
  }, 120_000);

  it("runs twice cleanly and prints counts, never names or emails", () => {
    expect(outputs).toHaveLength(2);
    const people = DEMO_CLINICIANS.flatMap((clinician) => [clinician, ...clinician.patients]);
    for (const output of outputs) {
      expect(output).toContain("3 clinicians, 15 patients (SC-0001 to SC-0015), 450 responses, 6 open alerts");
      expect(output).not.toMatch(/Test Patient|Dr Test|@example\.test/);
      for (const person of people) {
        expect(output).not.toContain(person.displayName);
        expect(output).not.toContain(person.email);
      }
    }
  });

  it("creates exactly the demo accounts in the shared list, all with the demo password", async () => {
    const users = await prisma.user.findMany();
    const asStored = users
      .map(({ email, role, displayName }) => ({ email, role, displayName }))
      .sort((a, b) => a.email.localeCompare(b.email));
    const expected = DEMO_CLINICIANS.flatMap((clinician) => [
      { email: clinician.email, role: "CLINICIAN", displayName: clinician.displayName },
      ...clinician.patients.map((patient) => ({ email: patient.email, role: "PATIENT", displayName: patient.displayName })),
    ]).sort((a, b) => a.email.localeCompare(b.email));
    expect(asStored).toEqual(expected);
    expect(users).toHaveLength(18);

    // One hash for every account, so one compare checks them all.
    expect(new Set(users.map((user) => user.passwordHash)).size).toBe(1);
    expect(await bcrypt.compare(DEMO_PASSWORD, users[0]!.passwordHash)).toBe(true);
  });

  it("assigns each clinician their five patients from the shared list, each with a three-exercise plan", async () => {
    const profiles = await prisma.patientProfile.findMany({
      orderBy: { patientRef: "asc" },
      include: { exercisePlan: true, user: true, clinician: true },
    });
    expect(profiles.map((profile) => profile.patientRef)).toEqual(ALL_REFS);

    for (const clinician of DEMO_CLINICIANS) {
      const theirs = profiles.filter((profile) => profile.clinician.email === clinician.email);
      expect(theirs.map((profile) => [profile.patientRef, profile.user.email])).toEqual(
        clinician.patients.map((patient) => [patient.patientRef, patient.email]),
      );
    }
    // The browser tests (16 to 18) sign in as Dr Test Khan and expect SC-0001 to SC-0005.
    expect(
      profiles.filter((profile) => profile.clinician.email === "dr.khan@example.test").map((profile) => profile.patientRef),
    ).toEqual(["SC-0001", "SC-0002", "SC-0003", "SC-0004", "SC-0005"]);

    for (const profile of profiles) {
      expect(profile.clinician.role).toBe("CLINICIAN");
      expect(profile.exercisePlan?.items).toHaveLength(3);
    }
  });

  it("stores the active v1 questionnaire from the shared constant and the two alert rules", async () => {
    const questionnaires = await prisma.questionnaire.findMany();
    expect(questionnaires).toHaveLength(1);
    expect(questionnaires[0]).toMatchObject({
      code: DAILY_REHAB_CHECKIN.code,
      version: DAILY_REHAB_CHECKIN.version,
      isActive: true,
      items: DAILY_REHAB_CHECKIN.items,
    });

    const rules = await prisma.alertRule.findMany({ orderBy: { code: "asc" } });
    expect(rules.map(({ code, params, isActive }) => ({ code, params, isActive }))).toEqual([
      { code: "SEVERE_ITEM", params: { threshold: 8 }, isActive: true },
      { code: "WORSENING", params: { delta: 5, window: 7, minPrior: 3 }, isActive: true },
    ]);
  });

  it("stores 30 responses per patient, each with the shared total and its London date", async () => {
    const responses = await prisma.response.findMany({ include: { patientProfile: true } });
    expect(responses).toHaveLength(450);

    const perPatient = new Map<string, number>();
    for (const response of responses) {
      const ref = response.patientProfile.patientRef;
      perPatient.set(ref, (perPatient.get(ref) ?? 0) + 1);
      expect(response.totalScore).toBe(totalScore(answersOf(response.answers)));
      expect(dateOnly(response.checkInDate)).toBe(checkInDate(response.submittedAt));
    }
    expect([...perPatient.keys()].sort()).toEqual(ALL_REFS);
    expect([...perPatient.values()]).toEqual(Array.from({ length: 15 }, () => 30));
  });

  it("leaves today free for each clinician's first patient and gives the other twelve a check-in today", async () => {
    const todays = await prisma.response.findMany({
      where: { checkInDate: new Date(`${today}T00:00:00Z`) },
      include: { patientProfile: true },
    });
    expect(todays.map((response) => response.patientProfile.patientRef).sort()).toEqual(
      ALL_REFS.filter((ref) => !FREE_TODAY.includes(ref)),
    );
  });

  it("opens exactly six alerts, two per clinician, for today's check-ins from the severe and worsening patients", async () => {
    const alerts = await prisma.alert.findMany({ include: { patientProfile: true, rule: true, response: true } });
    const summary = alerts
      .map((alert) => ({
        patientRef: alert.patientProfile.patientRef,
        rule: alert.rule.code,
        status: alert.status,
        checkInDate: dateOnly(alert.response.checkInDate),
        sameResponseOwner: alert.response.patientProfileId === alert.patientProfileId,
      }))
      .sort((a, b) => a.patientRef.localeCompare(b.patientRef));
    const open = (patientRef: string, rule: string) => ({
      patientRef,
      rule,
      status: "OPEN",
      checkInDate: today,
      sameResponseOwner: true,
    });
    expect(summary).toEqual([
      open("SC-0003", "SEVERE_ITEM"),
      open("SC-0005", "WORSENING"),
      open("SC-0008", "SEVERE_ITEM"),
      open("SC-0010", "WORSENING"),
      open("SC-0013", "SEVERE_ITEM"),
      open("SC-0015", "WORSENING"),
    ]);
  });

  it("has no other check-in that would trip a rule, using the stored rule parameters", async () => {
    const rules = await prisma.alertRule.findMany();
    const severe = rules.find((rule) => rule.code === "SEVERE_ITEM")?.params as SevereItemParams;
    const worsening = rules.find((rule) => rule.code === "WORSENING")?.params as WorseningParams;

    const profiles = await prisma.patientProfile.findMany({
      orderBy: { patientRef: "asc" },
      include: { responses: { orderBy: { checkInDate: "asc" } } },
    });
    const fired: string[] = [];
    for (const profile of profiles) {
      profile.responses.forEach((response, index) => {
        const priorTotals = profile.responses
          .slice(0, index)
          .map((earlier) => earlier.totalScore)
          .reverse();
        const date = dateOnly(response.checkInDate);
        if (evaluateSevereItem(answersOf(response.answers), severe)) {
          fired.push(`${profile.patientRef} ${date} SEVERE_ITEM`);
        }
        if (evaluateWorsening(response.totalScore, priorTotals, worsening)) {
          fired.push(`${profile.patientRef} ${date} WORSENING`);
        }
      });
    }
    expect(fired).toEqual([
      `SC-0003 ${today} SEVERE_ITEM`,
      `SC-0005 ${today} WORSENING`,
      `SC-0008 ${today} SEVERE_ITEM`,
      `SC-0010 ${today} WORSENING`,
      `SC-0013 ${today} SEVERE_ITEM`,
      `SC-0015 ${today} WORSENING`,
    ]);
  });
});
