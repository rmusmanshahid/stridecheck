import { checkInDate } from "@stridecheck/shared";
import type { Express } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";
import type { Notifier } from "../src/lib/notifier.ts";
import {
  addDays,
  type CheckInSetup,
  createCheckInSetup,
  createResponse,
  loginAs,
  resetDatabase,
} from "./helpers.ts";

// POST /patients/me/responses against the real test database. The notifier is
// the only thing mocked (SPEC §8). Every test starts from an empty database and
// the same fixtures, because several of them check in as the same patient on
// the same day.

const CHECK_IN = "/api/v1/patients/me/responses";

// Total 9, no scale at 8: trips nothing without history.
const ORDINARY = { pain: 4, fatigue: 3, mobility: 2, exercises: ["heel-slides", "quad-sets"] };
// Pain 8 trips SEVERE_ITEM; with no history, WORSENING cannot fire.
const SEVERE = { pain: 8, fatigue: 1, mobility: 1, exercises: ["heel-slides"] };

const today = () => checkInDate(new Date());
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

let setup: CheckInSetup;
let notify: ReturnType<typeof vi.fn<Notifier["notify"]>>;
let app: Express;
let patientCookie: string;

beforeEach(async () => {
  await resetDatabase();
  setup = await createCheckInSetup();
  notify = vi.fn<Notifier["notify"]>().mockResolvedValue(undefined);
  app = createApp({ notifier: { notify } });
  patientCookie = await loginAs(app, setup.patient.email, setup.patient.password);
});

function checkIn(body: object, cookie = patientCookie) {
  return request(app).post(CHECK_IN).set("Cookie", cookie).send(body);
}

async function savedCounts() {
  return {
    responses: await prisma.response.count(),
    alerts: await prisma.alert.count(),
    audits: await prisma.auditLog.count(),
  };
}

describe("POST /patients/me/responses: stored check-in (SPEC §8 test 6)", () => {
  it("returns 201 and stores the answers, the computed total and today's London date", async () => {
    const res = await checkIn(ORDINARY);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      submittedAt: expect.any(String),
      checkInDate: today(),
      totalScore: 9,
      answers: ORDINARY,
    });

    const stored = await prisma.response.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(stored.patientProfileId).toBe(setup.patientProfileId);
    expect(stored.questionnaireId).toBe(setup.questionnaireId);
    expect(stored.answers).toEqual(ORDINARY);
    expect(stored.totalScore).toBe(9);
    expect(dateOnly(stored.checkInDate)).toBe(today());
  });

  it("returns 409 for a second check-in the same day, keeps one row, and sends no notification", async () => {
    expect((await checkIn(ORDINARY)).status).toBe(201);

    // Severe this time: if anything ran before the duplicate was refused, it would notify.
    const second = await checkIn(SEVERE);

    expect(second.status).toBe(409);
    expect(second.body).toEqual({
      error: { code: "ALREADY_SUBMITTED_TODAY", message: "You have already checked in today", details: [] },
    });
    expect(await savedCounts()).toEqual({ responses: 1, alerts: 0, audits: 1 });
    expect(notify).not.toHaveBeenCalled();
  });

  it("returns no alert information to the patient, even when a rule fires", async () => {
    const res = await checkIn(SEVERE);

    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(["answers", "checkInDate", "id", "submittedAt", "totalScore"]);
    expect(JSON.stringify(res.body)).not.toMatch(/alert|SEVERE_ITEM|WORSENING/i);
  });
});

describe("POST /patients/me/responses: alerts, audit and notification (SPEC §8 test 7)", () => {
  it("a severe check-in creates one OPEN SEVERE_ITEM alert and one audit row, and notifies once with no names", async () => {
    const res = await checkIn(SEVERE);
    expect(res.status).toBe(201);

    const alerts = await prisma.alert.findMany({ include: { rule: true } });
    expect(alerts.map((alert) => ({ rule: alert.rule.code, status: alert.status }))).toEqual([
      { rule: "SEVERE_ITEM", status: "OPEN" },
    ]);
    expect(alerts[0]?.responseId).toBe(res.body.id);
    expect(alerts[0]?.patientProfileId).toBe(setup.patientProfileId);

    const audits = await prisma.auditLog.findMany();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorUserId: setup.patient.id,
      action: "RESPONSE_SUBMITTED",
      entityType: "Response",
      entityId: res.body.id,
      meta: { totalScore: 10 },
    });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({ patientRef: "SC-T001", ruleCode: "SEVERE_ITEM", totalScore: 10 });
    const sent = JSON.stringify(notify.mock.calls);
    expect(sent).not.toContain("Test Patient Checkin");
    expect(sent).not.toContain("@example.test");
  });

  it("an ordinary check-in with no history creates no alert and sends nothing, but is audited", async () => {
    expect((await checkIn(ORDINARY)).status).toBe(201);

    expect(await savedCounts()).toEqual({ responses: 1, alerts: 0, audits: 1 });
    expect(notify).not.toHaveBeenCalled();
  });

  it("WORSENING fires with three earlier check-ins when today's total is at least 5 above their average", async () => {
    for (const daysAgo of [1, 2, 3]) {
      await createResponse(setup, addDays(today(), -daysAgo), { pain: 3, fatigue: 3, mobility: 3 }); // total 9
    }

    // Total 15 = average 9 + 5, and no scale reaches 8.
    const res = await checkIn({ pain: 5, fatigue: 5, mobility: 5, exercises: [] });

    expect(res.status).toBe(201);
    const alerts = await prisma.alert.findMany({ include: { rule: true } });
    expect(alerts.map((alert) => alert.rule.code)).toEqual(["WORSENING"]);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({ patientRef: "SC-T001", ruleCode: "WORSENING", totalScore: 15 });
  });

  it("WORSENING does not fire with only two earlier check-ins", async () => {
    for (const daysAgo of [1, 2]) {
      await createResponse(setup, addDays(today(), -daysAgo), { pain: 3, fatigue: 3, mobility: 3 });
    }

    const res = await checkIn({ pain: 5, fatigue: 5, mobility: 5, exercises: [] });

    expect(res.status).toBe(201);
    expect(await prisma.alert.count()).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it("a notifier that throws does not undo the check-in: 201, and the alert is saved", async () => {
    notify.mockRejectedValue(new Error("SNS unavailable"));

    const res = await checkIn(SEVERE);

    expect(res.status).toBe(201);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(await savedCounts()).toEqual({ responses: 1, alerts: 1, audits: 1 });
  });

  it("a failure while running the rules saves nothing: the response, alerts and audit are one transaction", async () => {
    // The rules run after the response is inserted; invalid stored parameters
    // make the WORSENING rule throw at that point.
    await prisma.alertRule.update({ where: { id: setup.ruleIds.worsening }, data: { params: { window: "seven" } } });

    const res = await checkIn(SEVERE);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL_ERROR", message: "Something went wrong", details: [] } });
    expect(await savedCounts()).toEqual({ responses: 0, alerts: 0, audits: 0 });
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("POST /patients/me/responses: validation (SPEC §8 test 12)", () => {
  it.each([
    { name: "pain 11", body: { ...ORDINARY, pain: 11 }, field: "pain" },
    { name: "a missing item (no pain)", body: { fatigue: 3, mobility: 2, exercises: [] }, field: "pain" },
    {
      name: "a client-sent totalScore (an unknown field)",
      body: { ...ORDINARY, totalScore: 0 },
      field: "totalScore",
      message: "Unknown field",
    },
    { name: "an exercise not in the patient's plan", body: { ...ORDINARY, exercises: ["calf-raises"] }, field: "exercises.0" },
  ])("rejects $name with 400 naming the field, saves nothing and sends nothing", async ({ body, field, message }) => {
    // Each body would otherwise be saved; pain 11 would also trip SEVERE_ITEM.
    const res = await checkIn(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    const detail = (res.body.error.details as { field: string; message: string }[]).find((d) => d.field === field);
    expect(detail, `no detail for ${field}`).toBeDefined();
    if (message) expect(detail?.message).toBe(message);
    expect(await savedCounts()).toEqual({ responses: 0, alerts: 0, audits: 0 });
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("POST /patients/me/responses: wrong role", () => {
  it("a clinician posting a check-in gets 403 and nothing is saved", async () => {
    const clinicianCookie = await loginAs(app, setup.clinician.email, setup.clinician.password);

    const res = await checkIn(ORDINARY, clinicianCookie);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: { code: "FORBIDDEN", message: "Not allowed", details: [] } });
    expect(await savedCounts()).toEqual({ responses: 0, alerts: 0, audits: 0 });
  });
});
