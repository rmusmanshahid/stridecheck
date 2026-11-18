import { checkInDate } from "@stridecheck/shared";
import type { Express } from "express";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";
import {
  addDays,
  type CheckInSetup,
  createAlert,
  createCheckInSetup,
  createPatient,
  createResponse,
  createUser,
  loginAs,
  resetDatabase,
} from "./helpers.ts";

// The clinician API against the real test database. Two clinicians: A (from
// createCheckInSetup, with SC-T001 who can sign in, plus the patients below)
// and B, with one patient of their own. Each patient is shaped to exercise one
// step of the concern order. Tests that acknowledge create their own alerts.

const LIST = "/api/v1/clinicians/me/patients";
const NONEXISTENT_ID = "00000000-0000-4000-8000-000000000000";
const FORBIDDEN = { error: { code: "FORBIDDEN", message: "Not allowed", details: [] } };

const TOTAL_6 = { pain: 2, fatigue: 2, mobility: 2 };
const TOTAL_9 = { pain: 3, fatigue: 3, mobility: 3 };
const TOTAL_10 = { pain: 4, fatigue: 3, mobility: 3 };
const TOTAL_12 = { pain: 4, fatigue: 4, mobility: 4 };
const TOTAL_15 = { pain: 5, fatigue: 5, mobility: 5 };
const TOTAL_20 = { pain: 7, fatigue: 7, mobility: 6 };

let setup: CheckInSetup;
let app: Express;
let clinicianCookie: string;
let patientCookie: string;
const today = checkInDate(new Date());
const profileIds: Record<string, string> = {};
let todayResponseOfT104: string;
let otherPatientId: string;
let otherAlertId: string;

beforeAll(async () => {
  await resetDatabase();
  setup = await createCheckInSetup();
  profileIds["SC-T001"] = setup.patientProfileId; // never checked in
  const target = (ref: string) => ({ patientProfileId: profileIds[ref]!, questionnaireId: setup.questionnaireId });
  const add = async (ref: string) => {
    profileIds[ref] = await createPatient({ clinicianUserId: setup.clinician.id, patientRef: ref });
  };

  // Two open alerts.
  await add("SC-T108");
  const t108 = await createResponse(target("SC-T108"), today, TOTAL_10);
  await createAlert({ patientProfileId: profileIds["SC-T108"]!, responseId: t108, ruleId: setup.ruleIds.severeItem });
  await createAlert({ patientProfileId: profileIds["SC-T108"]!, responseId: t108, ruleId: setup.ruleIds.worsening });
  // One open alert, and one acknowledged that must not count.
  await add("SC-T107");
  const t107 = await createResponse(target("SC-T107"), today, TOTAL_10);
  await createAlert({ patientProfileId: profileIds["SC-T107"]!, responseId: t107, ruleId: setup.ruleIds.severeItem });
  await createAlert({
    patientProfileId: profileIds["SC-T107"]!,
    responseId: t107,
    ruleId: setup.ruleIds.worsening,
    status: "ACKNOWLEDGED",
  });
  // No alerts: never checked in (SC-T106, and SC-T001), then five days ago, then today.
  await add("SC-T106");
  await add("SC-T105");
  await createResponse(target("SC-T105"), addDays(today, -5), TOTAL_10);
  // Today, highest total, one check-in only (no trend).
  await add("SC-T104");
  todayResponseOfT104 = await createResponse(target("SC-T104"), today, TOTAL_20);
  // Today, equal totals of 12: trend up, flat, down, none.
  await add("SC-T103");
  await createResponse(target("SC-T103"), addDays(today, -1), TOTAL_9);
  await createResponse(target("SC-T103"), today, TOTAL_12);
  await add("SC-T102");
  await createResponse(target("SC-T102"), addDays(today, -1), TOTAL_12);
  await createResponse(target("SC-T102"), today, TOTAL_12);
  await add("SC-T101");
  await createResponse(target("SC-T101"), addDays(today, -1), TOTAL_15);
  await createResponse(target("SC-T101"), today, TOTAL_12);
  await add("SC-T100");
  await createResponse(target("SC-T100"), today, TOTAL_12);
  // Identical apart from the reference, added out of order: patientRef decides.
  await add("SC-T110");
  await createResponse(target("SC-T110"), today, TOTAL_6);
  await add("SC-T109");
  await createResponse(target("SC-T109"), today, TOTAL_6);

  // Clinician B and their patient, with an open alert.
  const other = await createUser({ email: "dr.other@example.test", role: "CLINICIAN", displayName: "Dr Test Other" });
  otherPatientId = await createPatient({ clinicianUserId: other.id, patientRef: "SC-T201" });
  const otherResponse = await createResponse(
    { patientProfileId: otherPatientId, questionnaireId: setup.questionnaireId },
    today,
    TOTAL_10,
  );
  otherAlertId = await createAlert({
    patientProfileId: otherPatientId,
    responseId: otherResponse,
    ruleId: setup.ruleIds.severeItem,
  });

  app = createApp({ notifier: { notify: vi.fn().mockResolvedValue(undefined) } });
  clinicianCookie = await loginAs(app, setup.clinician.email, setup.clinician.password);
  patientCookie = await loginAs(app, setup.patient.email, setup.patient.password);
});

async function listAsClinician() {
  const res = await request(app).get(LIST).set("Cookie", clinicianCookie);
  expect(res.status).toBe(200);
  return res.body as {
    id: string;
    patientRef: string;
    lastCheckInAt: string | null;
    latestTotal: number | null;
    trend: string | null;
    openAlerts: number;
    daysSinceCheckIn: number | null;
  }[];
}

describe("GET /clinicians/me/patients (SPEC §8 test 8)", () => {
  it("lists only the clinician's own patients, in concern order", async () => {
    const rows = await listAsClinician();

    expect(rows.map((row) => row.patientRef)).toEqual([
      "SC-T108", // 2 open alerts
      "SC-T107", // 1 open alert
      "SC-T001", // never checked in (tie with SC-T106, broken by patientRef)
      "SC-T106", // never checked in
      "SC-T105", // 5 days since the last check-in
      "SC-T104", // today, total 20
      "SC-T103", // today, total 12, trend up
      "SC-T102", // today, total 12, flat
      "SC-T101", // today, total 12, down
      "SC-T100", // today, total 12, no trend
      "SC-T109", // today, total 6, no trend; patientRef before SC-T110
      "SC-T110",
    ]);
    expect(rows.map((row) => row.id)).not.toContain(otherPatientId);
  });

  it("counts only open alerts", async () => {
    const rows = await listAsClinician();
    const alertsOf = (ref: string) => rows.find((row) => row.patientRef === ref)?.openAlerts;

    expect(alertsOf("SC-T108")).toBe(2);
    expect(alertsOf("SC-T107")).toBe(1); // its acknowledged alert is not counted
    expect(alertsOf("SC-T105")).toBe(0);
  });

  it("reports daysSinceCheckIn, latestTotal, trend and lastCheckInAt correctly", async () => {
    const rows = await listAsClinician();
    const row = (ref: string) => rows.find((candidate) => candidate.patientRef === ref)!;

    expect(row("SC-T105")).toMatchObject({ daysSinceCheckIn: 5, latestTotal: 10, trend: null });
    expect(row("SC-T104")).toMatchObject({ daysSinceCheckIn: 0, latestTotal: 20, trend: null });
    expect(row("SC-T106")).toMatchObject({ daysSinceCheckIn: null, latestTotal: null, trend: null, lastCheckInAt: null });
    expect(row("SC-T103").trend).toBe("up");
    expect(row("SC-T102").trend).toBe("flat");
    expect(row("SC-T101").trend).toBe("down");
    expect(row("SC-T104").lastCheckInAt).toBe(new Date(`${today}T11:00:00Z`).toISOString());
  });
});

describe("Row-level access (SPEC §8 test 9, remaining cases)", () => {
  it.each(["", "/responses", "/alerts"])(
    "GET /patients/:id%s on another clinician's patient is 403, the same as for an id that does not exist",
    async (suffix) => {
      const others = await request(app).get(`/api/v1/patients/${otherPatientId}${suffix}`).set("Cookie", clinicianCookie);
      const missing = await request(app).get(`/api/v1/patients/${NONEXISTENT_ID}${suffix}`).set("Cookie", clinicianCookie);

      expect(others.status).toBe(403);
      expect(others.body).toEqual(FORBIDDEN);
      expect(missing.status).toBe(403);
      expect(missing.body).toEqual(others.body);
    },
  );

  it("acknowledging another clinician's alert is 403, the same as for one that does not exist, and changes nothing", async () => {
    const others = await request(app).post(`/api/v1/alerts/${otherAlertId}/acknowledge`).set("Cookie", clinicianCookie);
    const missing = await request(app).post(`/api/v1/alerts/${NONEXISTENT_ID}/acknowledge`).set("Cookie", clinicianCookie);

    expect(others.status).toBe(403);
    expect(others.body).toEqual(FORBIDDEN);
    expect(missing.body).toEqual(others.body);
    const alert = await prisma.alert.findUniqueOrThrow({ where: { id: otherAlertId }, select: { status: true } });
    expect(alert.status).toBe("OPEN");
  });

  it.each([LIST, "/api/v1/patients/{own}"])("a patient calling %s gets 403", async (path) => {
    const res = await request(app)
      .get(path.replace("{own}", setup.patientProfileId))
      .set("Cookie", patientCookie);

    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
  });
});

describe("GET /patients/:id audit", () => {
  it("writes one PATIENT_VIEWED row for a view, and none for a refused one", async () => {
    const viewed = () => prisma.auditLog.findMany({ where: { action: "PATIENT_VIEWED" } });
    const before = (await viewed()).length;

    const own = await request(app).get(`/api/v1/patients/${profileIds["SC-T104"]}`).set("Cookie", clinicianCookie);
    expect(own.status).toBe(200);
    const afterView = await viewed();
    expect(afterView).toHaveLength(before + 1);
    expect(afterView.at(-1)).toMatchObject({
      actorUserId: setup.clinician.id,
      entityType: "PatientProfile",
      entityId: profileIds["SC-T104"],
    });

    const refused = await request(app).get(`/api/v1/patients/${otherPatientId}`).set("Cookie", clinicianCookie);
    expect(refused.status).toBe(403);
    expect(await viewed()).toHaveLength(before + 1);
  });
});

describe("POST /alerts/:id/acknowledge (SPEC §8 test 10)", () => {
  const newAlert = () =>
    createAlert({
      patientProfileId: profileIds["SC-T104"]!,
      responseId: todayResponseOfT104,
      ruleId: setup.ruleIds.severeItem,
    });

  it("moves the alert to ACKNOWLEDGED, records who and when, and writes the audit row", async () => {
    const alertId = await newAlert();
    const before = Date.now();

    const res = await request(app).post(`/api/v1/alerts/${alertId}/acknowledge`).set("Cookie", clinicianCookie);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: alertId, ruleCode: "SEVERE_ITEM", status: "ACKNOWLEDGED" });
    const stored = await prisma.alert.findUniqueOrThrow({
      where: { id: alertId },
      select: { status: true, acknowledgedByUserId: true, acknowledgedAt: true },
    });
    expect(stored.status).toBe("ACKNOWLEDGED");
    expect(stored.acknowledgedByUserId).toBe(setup.clinician.id);
    expect(stored.acknowledgedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
    const audits = await prisma.auditLog.findMany({ where: { action: "ALERT_ACKNOWLEDGED", entityId: alertId } });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorUserId: setup.clinician.id, entityType: "Alert", meta: { ruleCode: "SEVERE_ITEM" } });
  });

  it("answers a second acknowledge with 409 and writes no second audit row", async () => {
    const alertId = await newAlert();
    const acknowledge = () => request(app).post(`/api/v1/alerts/${alertId}/acknowledge`).set("Cookie", clinicianCookie);

    expect((await acknowledge()).status).toBe(200);
    const second = await acknowledge();

    expect(second.status).toBe(409);
    expect(second.body).toEqual({
      error: { code: "ALREADY_ACKNOWLEDGED", message: "This alert has already been acknowledged", details: [] },
    });
    expect(await prisma.auditLog.count({ where: { action: "ALERT_ACKNOWLEDGED", entityId: alertId } })).toBe(1);
  });
});
