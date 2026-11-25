import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { mediumDate } from "@/lib/dates";
import type { CheckIn, PatientProfile } from "@/lib/patient-api";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import { HistoryTable } from "./history-table";

// Test U4.2, the patient's side: the history table never marks a check-in
// "Alert", because patients see no alerts (SPEC §7). The API is mocked with
// MSW; any request for alerts would have no handler and fail the test.

const PROFILE: PatientProfile = {
  patientRef: "SC-T001",
  displayName: "Test Patient One",
  pathway: "Test pathway",
  startedAt: "2026-11-01T00:00:00.000Z",
  exercisePlan: [],
};

// The middle check-in is the one that raised an alert on the record's test.
const DATES = ["2026-11-18", "2026-11-17", "2026-11-16"];
const checkIn = (checkInDate: string): CheckIn => ({
  id: `response-${checkInDate}`,
  submittedAt: `${checkInDate}T09:00:00.000Z`,
  checkInDate,
  totalScore: 12,
  answers: { pain: 4, fatigue: 4, mobility: 4, exercises: [] },
});

setupMswServer(
  http.get("/api/v1/patients/me", () => HttpResponse.json(PROFILE)),
  http.get("/api/v1/patients/me/responses", () => HttpResponse.json(DATES.map(checkIn))),
);

describe("Patient's check-in history (test U4.2)", () => {
  it("marks no check-in with an alert", async () => {
    renderWithQueryClient(<HistoryTable />);
    const table = await screen.findByRole("table", { name: "Your check-ins, newest first" });

    expect(within(table).getAllByRole("rowheader").map((header) => header.textContent)).toEqual(
      DATES.map(mediumDate),
    );
    expect(within(table).queryByText(/alert/i)).toBeNull();
  });
});
