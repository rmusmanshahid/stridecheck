import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  DAILY_REHAB_CHECKIN,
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
// database, the way `pnpm seed` runs it, then read back what it wrote.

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

describe("seed", () => {
  let outputs: string[] = [];

  beforeAll(async () => {
    await resetDatabase();
    // Twice: the second run must wipe and reinsert without hitting a unique constraint.
    outputs = [runSeed(), runSeed()];
  }, 60_000);

  it("runs twice cleanly and prints counts, never names or emails", () => {
    expect(outputs).toHaveLength(2);
    for (const output of outputs) {
      expect(output).toContain("150 responses, 2 open alerts");
      expect(output).not.toMatch(/Test Patient|Khan|@example\.test/);
    }
  });

  it("creates one clinician and five patients, all assigned to that clinician, each with a three-exercise plan", async () => {
    const clinicians = await prisma.user.findMany({ where: { role: "CLINICIAN" } });
    expect(clinicians).toHaveLength(1);

    const profiles = await prisma.patientProfile.findMany({
      orderBy: { patientRef: "asc" },
      include: { exercisePlan: true },
    });
    expect(profiles.map((profile) => profile.patientRef)).toEqual([
      "SC-0001",
      "SC-0002",
      "SC-0003",
      "SC-0004",
      "SC-0005",
    ]);
    for (const profile of profiles) {
      expect(profile.clinicianUserId).toBe(clinicians[0]?.id);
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
    expect(responses).toHaveLength(150);

    const perPatient = new Map<string, number>();
    for (const response of responses) {
      const ref = response.patientProfile.patientRef;
      perPatient.set(ref, (perPatient.get(ref) ?? 0) + 1);
      expect(response.totalScore).toBe(totalScore(answersOf(response.answers)));
      expect(dateOnly(response.checkInDate)).toBe(checkInDate(response.submittedAt));
    }
    expect([...perPatient.values()]).toEqual([30, 30, 30, 30, 30]);
  });

  it("leaves today free for SC-0001 and gives the other four patients a check-in today", async () => {
    const todays = await prisma.response.findMany({
      where: { checkInDate: new Date(`${today}T00:00:00Z`) },
      include: { patientProfile: true },
    });
    expect(todays.map((response) => response.patientProfile.patientRef).sort()).toEqual([
      "SC-0002",
      "SC-0003",
      "SC-0004",
      "SC-0005",
    ]);
  });

  it("opens exactly two alerts, for today's check-ins from SC-0003 (SEVERE_ITEM) and SC-0005 (WORSENING)", async () => {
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
    expect(summary).toEqual([
      { patientRef: "SC-0003", rule: "SEVERE_ITEM", status: "OPEN", checkInDate: today, sameResponseOwner: true },
      { patientRef: "SC-0005", rule: "WORSENING", status: "OPEN", checkInDate: today, sameResponseOwner: true },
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
    expect(fired).toEqual([`SC-0003 ${today} SEVERE_ITEM`, `SC-0005 ${today} WORSENING`]);
  });
});
