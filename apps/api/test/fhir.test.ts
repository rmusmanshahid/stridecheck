import { DAILY_REHAB_CHECKIN, toFhirQuestionnaire, toFhirQuestionnaireResponse } from "@stridecheck/shared";
import type { Express } from "express";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { getConfig } from "../src/lib/config.ts";
import { prisma } from "../src/lib/db.ts";
import { type CheckInSetup, createCheckInSetup, createUser, loginAs, resetDatabase } from "./helpers.ts";

// SPEC §8 test 11: the FHIR endpoints return the mapped resource; 403 when
// unassigned. Clinician A (from createCheckInSetup) has SC-T001, who checks in
// through the API; clinician B has no patients. The last test activates a
// version 2 of the questionnaire, so it runs last.

const QUESTIONNAIRE = "/api/v1/fhir/Questionnaire/daily-rehab-checkin";
const responsePath = (id: string) => `/api/v1/fhir/QuestionnaireResponse/${id}`;
const NONEXISTENT_ID = "00000000-0000-4000-8000-000000000000";
const FORBIDDEN = { error: { code: "FORBIDDEN", message: "Not allowed", details: [] } };
const ANSWERS = { pain: 4, fatigue: 6, mobility: 3, exercises: ["heel-slides", "quad-sets"] };

let app: Express;
let setup: CheckInSetup;
let base: string;
let clinicianCookie: string;
let otherClinicianCookie: string;
let patientCookie: string;
let checkIn: { id: string; submittedAt: string };

beforeAll(async () => {
  await resetDatabase();
  setup = await createCheckInSetup();
  const otherClinician = await createUser({ email: "dr.other.fhir@example.test", role: "CLINICIAN" });
  app = createApp({ notifier: { notify: vi.fn().mockResolvedValue(undefined) } });
  base = getConfig().fhirBaseUrl;
  clinicianCookie = await loginAs(app, setup.clinician.email, setup.clinician.password);
  otherClinicianCookie = await loginAs(app, otherClinician.email, otherClinician.password);
  patientCookie = await loginAs(app, setup.patient.email, setup.patient.password);
  const saved = await request(app).post("/api/v1/patients/me/responses").set("Cookie", patientCookie).send(ANSWERS);
  expect(saved.status).toBe(201);
  checkIn = saved.body as { id: string; submittedAt: string };
});

const mappedCheckIn = () =>
  toFhirQuestionnaireResponse(
    { patientProfileId: setup.patientProfileId, submittedAt: new Date(checkIn.submittedAt), answers: ANSWERS },
    DAILY_REHAB_CHECKIN,
    base,
  );

describe("FHIR endpoints (SPEC §8 test 11)", () => {
  it("GET /fhir/Questionnaire/:code returns the mapped active questionnaire as FHIR JSON", async () => {
    const res = await request(app).get(QUESTIONNAIRE).set("Cookie", clinicianCookie);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/fhir\+json/);
    expect(JSON.parse(res.text)).toEqual(toFhirQuestionnaire(DAILY_REHAB_CHECKIN, base));
    expect(JSON.parse(res.text)).toMatchObject({
      resourceType: "Questionnaire",
      url: `${base}/fhir/Questionnaire/daily-rehab-checkin`,
      version: "1",
    });

    const unknown = await request(app).get("/api/v1/fhir/Questionnaire/no-such-code").set("Cookie", clinicianCookie);
    expect(unknown.status).toBe(404);
  });

  it("GET /fhir/QuestionnaireResponse/:responseId returns the mapped check-in to the assigned clinician", async () => {
    const res = await request(app).get(responsePath(checkIn.id)).set("Cookie", clinicianCookie);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/fhir\+json/);
    const body = JSON.parse(res.text);
    expect(body).toEqual(mappedCheckIn());
    expect(body).toMatchObject({
      resourceType: "QuestionnaireResponse",
      status: "completed",
      questionnaire: `${base}/fhir/Questionnaire/daily-rehab-checkin|1`,
      subject: { reference: `Patient/${setup.patientProfileId}` },
    });
  });

  it("refuses everyone else: 403 for an unassigned or unknown response and for a patient, 401 without a cookie", async () => {
    const unassigned = await request(app).get(responsePath(checkIn.id)).set("Cookie", otherClinicianCookie);
    const unknown = await request(app).get(responsePath(NONEXISTENT_ID)).set("Cookie", clinicianCookie);
    expect([unassigned.status, unassigned.body]).toEqual([403, FORBIDDEN]);
    expect([unknown.status, unknown.body]).toEqual([403, FORBIDDEN]);

    for (const path of [QUESTIONNAIRE, responsePath(checkIn.id)]) {
      const asPatient = await request(app).get(path).set("Cookie", patientCookie);
      const signedOut = await request(app).get(path);
      expect([path, asPatient.status, signedOut.status]).toEqual([path, 403, 401]);
    }
  });

  it("keeps a check-in pointing at the version answered once a newer version is active", async () => {
    await prisma.questionnaire.create({
      data: {
        code: DAILY_REHAB_CHECKIN.code,
        version: 2,
        title: "Daily rehabilitation check-in, test version 2",
        items: DAILY_REHAB_CHECKIN.items,
        isActive: true,
      },
    });

    const questionnaire = await request(app).get(QUESTIONNAIRE).set("Cookie", clinicianCookie);
    const response = await request(app).get(responsePath(checkIn.id)).set("Cookie", clinicianCookie);

    expect(JSON.parse(questionnaire.text)).toMatchObject({ version: "2", title: "Daily rehabilitation check-in, test version 2" });
    expect(JSON.parse(response.text)).toEqual(mappedCheckIn());
    expect(JSON.parse(response.text).questionnaire).toMatch(/\|1$/);
  });
});
