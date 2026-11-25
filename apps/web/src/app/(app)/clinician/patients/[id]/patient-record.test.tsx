import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { PatientAlert, PatientRecord as Record } from "@/lib/clinician-api";
import { longDate, mediumDate } from "@/lib/dates";
import type { CheckIn } from "@/lib/patient-api";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import { PatientRecord } from "./patient-record";

// Test U4.2, the record's side: the check-in table on a patient record marks
// the check-in that raised an open alert, and only that one, with "Alert"
// under its date. Test U5.2: the open alert shows the three scores of that
// check-in. The record, check-ins and open alerts come from the API mocked
// with MSW; the page reads the patient id from the URL.

const PATIENT_ID = "11111111-1111-4111-8111-111111111111";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: PATIENT_ID }) }));

const RECORD: Record = {
  id: PATIENT_ID,
  patientRef: "SC-T001",
  name: "Test Patient One",
  pathway: "Test pathway",
  startedAt: "2026-11-01T00:00:00.000Z",
  exercisePlan: [],
};

const checkIn = (checkInDate: string, pain = 4, fatigue = 4, mobility = 4): CheckIn => ({
  id: `response-${checkInDate}`,
  submittedAt: `${checkInDate}T09:00:00.000Z`,
  checkInDate,
  totalScore: pain + fatigue + mobility,
  answers: { pain, fatigue, mobility, exercises: [] },
});

// Newest first, as the API sends them; the middle one raised the open alert.
const CHECK_INS = [checkIn("2026-11-18"), checkIn("2026-11-17", 8, 3, 3), checkIn("2026-11-16")];

const OPEN_ALERT: PatientAlert = {
  id: "alert-1",
  ruleCode: "SEVERE_ITEM",
  status: "OPEN",
  createdAt: "2026-11-17T09:00:00.000Z",
  responseId: "response-2026-11-17",
  checkInDate: "2026-11-17",
  totalScore: 14,
  acknowledgedAt: null,
};

setupMswServer(
  http.get(`/api/v1/patients/${PATIENT_ID}`, () => HttpResponse.json(RECORD)),
  http.get(`/api/v1/patients/${PATIENT_ID}/responses`, () => HttpResponse.json(CHECK_INS)),
  http.get(`/api/v1/patients/${PATIENT_ID}/alerts`, () => HttpResponse.json([OPEN_ALERT])),
);

describe("Check-in table on a patient record (test U4.2)", () => {
  it("marks the check-in with an open alert, and only that one", async () => {
    renderWithQueryClient(<PatientRecord />);
    const table = await screen.findByRole("table", { name: "SC-T001 check-ins, newest first" });

    // The mark is in the row header, so it is part of the row's name.
    await within(table).findByRole("rowheader", { name: `${mediumDate("2026-11-17")} Alert` });
    expect(within(table).getAllByRole("rowheader").map((header) => header.textContent)).toEqual([
      mediumDate("2026-11-18"),
      `${mediumDate("2026-11-17")} Alert`,
      mediumDate("2026-11-16"),
    ]);
  });

  it("shows the medium date, while the FHIR link's name keeps the long date", async () => {
    renderWithQueryClient(<PatientRecord />);
    const table = await screen.findByRole("table", { name: "SC-T001 check-ins, newest first" });

    expect(within(table).getAllByRole("rowheader")[0]?.textContent).toBe(mediumDate("2026-11-18"));
    expect(
      within(table).getByRole("link", {
        name: `View as FHIR, check-in of ${longDate("2026-11-18")}, opens in a new tab`,
      }),
    ).toBeTruthy();
  });
});

describe("Alert detail on a patient record (test U5.2)", () => {
  it("shows the scores of the check-in that raised the open alert", async () => {
    renderWithQueryClient(<PatientRecord />);
    const panel = await screen.findByRole("region", { name: "Open alerts" });
    const alert = await within(panel).findByRole("listitem");

    // The line appears once the check-ins have loaded.
    expect(await within(alert).findByText("Pain 8, fatigue 3, mobility 3")).toBeTruthy();
  });
});
