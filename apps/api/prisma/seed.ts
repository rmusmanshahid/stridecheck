import bcrypt from "bcryptjs";
import {
  DAILY_REHAB_CHECKIN,
  checkInDate,
  evaluateSevereItem,
  evaluateWorsening,
  totalScore,
} from "@stridecheck/shared";
import type { SevereItemParams, WorseningParams } from "@stridecheck/shared";
import { prisma } from "../src/lib/db.ts";

// Demo data: one clinician, five patients (SC-0001 to SC-0005), 30 days of
// check-ins each (150 in all), and the two open alerts that today's check-ins
// from SC-0003 and SC-0005 raise. Synthetic people only. Dates are relative to
// the day the seed runs, so "today" is always the run day.

// Demo credentials, shown on the login page. Synthetic accounts only.
const DEMO_PASSWORD = "stridecheck-demo";
const BCRYPT_COST = 12;

const DAYS = 30;

// The alert rules' parameters (SPEC §3). Written to `AlertRule.params`, and used
// below to check the generated data before anything is written.
const SEVERE_PARAMS: SevereItemParams = { threshold: 8 };
const WORSENING_PARAMS: WorseningParams = { delta: 5, window: 7, minPrior: 3 };

type RuleCode = "SEVERE_ITEM" | "WORSENING";
type Scores = { pain: number; fatigue: number; mobility: number };
type PlanItem = { id: string; name: string; targetPerDay: number };

type SeedPatient = {
  patientRef: string;
  displayName: string;
  email: string;
  pathway: string;
  plan: PlanItem[];
  // Typical scores at the start of the 30 days.
  baseline: Scores;
  // Recovery: every scale drops by 1 this many days apart. Omitted = flat.
  improveEveryDays?: number;
  // false: the 30 days end yesterday, so the patient can still check in today.
  endsToday: boolean;
  // Today's scores, for the two patients whose check-in today trips a rule.
  todayScores?: Scores;
  // The rule today's check-in is meant to trip; no other check-in may trip one.
  expectedAlert?: RuleCode;
};

const PATIENTS: SeedPatient[] = [
  {
    // Today is left free: the browser tests and the S2.8 production check submit as this patient.
    patientRef: "SC-0001",
    displayName: "Test Patient One",
    email: "patient.one@example.test",
    pathway: "Post-surgical knee rehab",
    plan: [
      { id: "heel-slides", name: "Heel slides", targetPerDay: 3 },
      { id: "quad-sets", name: "Quad sets", targetPerDay: 3 },
      { id: "straight-leg-raises", name: "Straight leg raises", targetPerDay: 2 },
    ],
    baseline: { pain: 5, fatigue: 4, mobility: 5 },
    improveEveryDays: 10,
    endsToday: false,
  },
  {
    patientRef: "SC-0002",
    displayName: "Test Patient Two",
    email: "patient.two@example.test",
    pathway: "Hip replacement recovery",
    plan: [
      { id: "ankle-pumps", name: "Ankle pumps", targetPerDay: 3 },
      { id: "glute-squeezes", name: "Glute squeezes", targetPerDay: 3 },
      { id: "hip-abduction", name: "Standing hip abduction", targetPerDay: 2 },
    ],
    baseline: { pain: 4, fatigue: 3, mobility: 4 },
    endsToday: true,
  },
  {
    // Today: pain 8 trips SEVERE_ITEM; the total (14) stays under WORSENING's line (11 + 5).
    patientRef: "SC-0003",
    displayName: "Test Patient Three",
    email: "patient.three@example.test",
    pathway: "Shoulder rehab after rotator cuff repair",
    plan: [
      { id: "pendulum-swings", name: "Pendulum swings", targetPerDay: 3 },
      { id: "wall-slides", name: "Wall slides", targetPerDay: 2 },
      { id: "shoulder-blade-squeezes", name: "Shoulder blade squeezes", targetPerDay: 3 },
    ],
    baseline: { pain: 4, fatigue: 4, mobility: 3 },
    endsToday: true,
    todayScores: { pain: 8, fatigue: 3, mobility: 3 },
    expectedAlert: "SEVERE_ITEM",
  },
  {
    patientRef: "SC-0004",
    displayName: "Test Patient Four",
    email: "patient.four@example.test",
    pathway: "Lower back pain programme",
    plan: [
      { id: "pelvic-tilts", name: "Pelvic tilts", targetPerDay: 2 },
      { id: "knee-to-chest", name: "Knee to chest stretch", targetPerDay: 2 },
      { id: "cat-camel", name: "Cat-camel", targetPerDay: 2 },
    ],
    baseline: { pain: 3, fatigue: 4, mobility: 4 },
    improveEveryDays: 15,
    endsToday: true,
  },
  {
    // Today: total 17 is at least 5 above the recent average (9), so WORSENING
    // fires, while no scale reaches 8, so SEVERE_ITEM does not.
    patientRef: "SC-0005",
    displayName: "Test Patient Five",
    email: "patient.five@example.test",
    pathway: "Ankle sprain rehab",
    plan: [
      { id: "ankle-circles", name: "Ankle circles", targetPerDay: 3 },
      { id: "calf-raises", name: "Calf raises", targetPerDay: 2 },
      { id: "single-leg-balance", name: "Single-leg balance", targetPerDay: 2 },
    ],
    baseline: { pain: 3, fatigue: 3, mobility: 3 },
    endsToday: true,
    todayScores: { pain: 6, fatigue: 6, mobility: 5 },
    expectedAlert: "WORSENING",
  },
];

type PlannedResponse = {
  checkInDate: string;
  submittedAt: Date;
  answers: Scores & { exercises: string[] };
  totalScore: number;
};

// "YYYY-MM-DD" plus or minus whole days, as calendar arithmetic (no time zones).
function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

// Each scale moves by -1, 0 or +1 from day to day, and the three moves always
// add up to 0, so the day's total changes only with the slow recovery. That
// keeps ordinary days clear of both alert rules.
const WOBBLE_OFFSET: Record<keyof Scores, number> = { pain: 0, fatigue: 1, mobility: 2 };

function dailyScores(patient: SeedPatient, day: number): Scores {
  const recovery = patient.improveEveryDays ? Math.floor(day / patient.improveEveryDays) : 0;
  const score = (linkId: keyof Scores) => {
    const wobble = ((day + WOBBLE_OFFSET[linkId]) % 3) - 1;
    return Math.min(10, Math.max(0, patient.baseline[linkId] - recovery + wobble));
  };
  return { pain: score("pain"), fatigue: score("fatigue"), mobility: score("mobility") };
}

// Most exercises done on most days; a different one is skipped every fourth day.
function completedExercises(plan: PlanItem[], day: number): string[] {
  return plan.filter((_, index) => (day + index) % 4 !== 0).map((item) => item.id);
}

// The patient's 30 check-ins, oldest first. Past ones at 11:00 UTC, which is
// on the same London date in summer and winter; today's at the moment of the run.
function planResponses(patient: SeedPatient, today: string, now: Date): PlannedResponse[] {
  const lastDate = patient.endsToday ? today : addDays(today, -1);
  const responses: PlannedResponse[] = [];
  for (let day = 0; day < DAYS; day++) {
    const date = addDays(lastDate, day - (DAYS - 1));
    const isToday = date === today;
    const scores = isToday && patient.todayScores ? patient.todayScores : dailyScores(patient, day);
    const answers = { ...scores, exercises: completedExercises(patient.plan, day) };
    const submittedAt = isToday ? now : new Date(`${date}T11:00:00Z`);
    if (checkInDate(submittedAt) !== date) {
      throw new Error(`Seed data check failed for ${patient.patientRef}: ${date} lands on another London date`);
    }
    responses.push({ checkInDate: date, submittedAt, answers, totalScore: totalScore(answers) });
  }
  return responses;
}

// Runs both rules over every check-in in order, as the API would have on each
// submission, and requires that the only firing is the patient's expected alert
// today. Runs before the database is touched, so bad data never gets written.
function checkRules(patient: SeedPatient, responses: PlannedResponse[], today: string): void {
  const fired: string[] = [];
  responses.forEach((response, index) => {
    const priorTotals = responses
      .slice(0, index)
      .map((earlier) => earlier.totalScore)
      .reverse(); // newest first
    if (evaluateSevereItem(response.answers, SEVERE_PARAMS)) fired.push(`${response.checkInDate} SEVERE_ITEM`);
    if (evaluateWorsening(response.totalScore, priorTotals, WORSENING_PARAMS)) {
      fired.push(`${response.checkInDate} WORSENING`);
    }
  });
  const expected = patient.expectedAlert ? [`${today} ${patient.expectedAlert}`] : [];
  if (fired.join(", ") !== expected.join(", ")) {
    throw new Error(
      `Seed data check failed for ${patient.patientRef}: rules fired [${fired.join(", ")}], ` +
        `expected [${expected.join(", ")}]`,
    );
  }
}

async function guardProduction(): Promise<void> {
  if (process.env["NODE_ENV"] !== "production") return;
  if (process.env["SEED_FORCE"] === "1") return;
  const users = await prisma.user.count();
  if (users > 0) {
    throw new Error(
      "Refusing to seed: NODE_ENV is production and the database already has users. " +
        "Seeding wipes every table, including the audit log. Set SEED_FORCE=1 to do it anyway.",
    );
  }
}

async function seed(): Promise<void> {
  await guardProduction();

  const now = new Date();
  const today = checkInDate(now);
  const planned = PATIENTS.map((patient) => ({ patient, responses: planResponses(patient, today, now) }));
  for (const { patient, responses } of planned) {
    checkRules(patient, responses, today);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST);

  // This is the only place AuditLog is ever cleared. The app treats it as
  // append-only; the seed wipes it because seeding replaces all demo data,
  // and the foreign keys (RESTRICT) mean users cannot go while audit rows
  // still point at them.
  await prisma.$executeRaw`
    TRUNCATE TABLE "Alert", "AlertRule", "AuditLog", "ExercisePlan", "Response",
      "Questionnaire", "PatientProfile", "User"
    CASCADE
  `;

  const clinician = await prisma.user.create({
    data: {
      email: "dr.khan@example.test",
      passwordHash,
      role: "CLINICIAN",
      displayName: "Dr Test Khan",
    },
  });

  const questionnaire = await prisma.questionnaire.create({
    data: {
      code: DAILY_REHAB_CHECKIN.code,
      version: DAILY_REHAB_CHECKIN.version,
      title: DAILY_REHAB_CHECKIN.title,
      items: DAILY_REHAB_CHECKIN.items,
      isActive: true,
    },
  });

  const rules: Record<RuleCode, { id: string }> = {
    SEVERE_ITEM: await prisma.alertRule.create({
      data: { questionnaireId: questionnaire.id, code: "SEVERE_ITEM", params: SEVERE_PARAMS, isActive: true },
    }),
    WORSENING: await prisma.alertRule.create({
      data: { questionnaireId: questionnaire.id, code: "WORSENING", params: WORSENING_PARAMS, isActive: true },
    }),
  };

  // Before every patient's first check-in.
  const startedAt = new Date(`${addDays(today, -(DAYS + 1))}T09:00:00Z`);

  for (const { patient, responses } of planned) {
    const user = await prisma.user.create({
      data: { email: patient.email, passwordHash, role: "PATIENT", displayName: patient.displayName },
    });
    const profile = await prisma.patientProfile.create({
      data: {
        userId: user.id,
        clinicianUserId: clinician.id,
        pathway: patient.pathway,
        patientRef: patient.patientRef,
        startedAt,
        exercisePlan: { create: { items: patient.plan } },
      },
    });

    await prisma.response.createMany({
      data: responses.map((response) => ({
        patientProfileId: profile.id,
        questionnaireId: questionnaire.id,
        submittedAt: response.submittedAt,
        checkInDate: new Date(`${response.checkInDate}T00:00:00Z`),
        answers: response.answers,
        totalScore: response.totalScore,
      })),
    });

    if (patient.expectedAlert) {
      const todaysResponse = await prisma.response.findUniqueOrThrow({
        where: {
          patientProfileId_checkInDate: {
            patientProfileId: profile.id,
            checkInDate: new Date(`${today}T00:00:00Z`),
          },
        },
      });
      await prisma.alert.create({
        data: {
          patientProfileId: profile.id,
          responseId: todaysResponse.id,
          ruleId: rules[patient.expectedAlert].id,
          status: "OPEN",
        },
      });
    }
  }

  const responseCount = planned.reduce((sum, { responses }) => sum + responses.length, 0);
  const alerts = planned
    .filter(({ patient }) => patient.expectedAlert)
    .map(({ patient }) => `${patient.patientRef} ${patient.expectedAlert}`);
  console.log(
    `Seed complete: 1 clinician, ${PATIENTS.length} patients (SC-0001 to SC-0005), ` +
      `${responseCount} responses, ${alerts.length} open alerts (${alerts.join(", ")}).`,
  );
}

try {
  await seed();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Seed failed");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
