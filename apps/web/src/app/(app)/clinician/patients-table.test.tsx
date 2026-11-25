import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { PatientListRow } from "@/lib/clinician-api";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import { PatientsTable } from "./patients-table";

// SPEC §8 test 14: the clinician's patient list, rendered against the API
// mocked with MSW. Each row below exercises one case.

const row = (patientRef: string, overrides: Partial<PatientListRow> = {}): PatientListRow => ({
  id: `id-${patientRef}`,
  patientRef,
  name: `Test Patient ${patientRef}`,
  pathway: "Test pathway",
  lastCheckInAt: "2026-11-17T11:00:00.000Z",
  latestTotal: 10,
  trend: "flat",
  openAlerts: 0,
  daysSinceCheckIn: 0,
  ...overrides,
});

const ROWS = [
  row("SC-T001", { openAlerts: 2 }),
  row("SC-T002", { openAlerts: 0 }),
  row("SC-T003", { daysSinceCheckIn: 2 }),
  row("SC-T004", { daysSinceCheckIn: 3 }),
  row("SC-T005", { daysSinceCheckIn: 7 }),
  row("SC-T006", { daysSinceCheckIn: null, lastCheckInAt: null, latestTotal: null, trend: null }),
];

setupMswServer(http.get("/api/v1/clinicians/me/patients", () => HttpResponse.json(ROWS)));

// The table row whose row header is the patientRef.
async function rowOf(patientRef: string) {
  const table = await screen.findByRole("table");
  const found = within(table)
    .getAllByRole("row")
    .find((candidate) => within(candidate).queryByRole("rowheader", { name: patientRef }));
  if (!found) throw new Error(`No row for ${patientRef}`);
  return found;
}

describe("Patient table row (SPEC §8 test 14)", () => {
  it.each([
    { patientRef: "SC-T001", text: "Alert (2)", icon: true },
    { patientRef: "SC-T002", text: "None", icon: false },
  ])("open alerts in $patientRef: shows $text, with the Warning icon: $icon", async ({ patientRef, text, icon }) => {
    renderWithQueryClient(<PatientsTable />);
    const found = await rowOf(patientRef);

    expect(within(found).getByText(text)).toBeTruthy();
    expect(within(found).queryAllByRole("img", { name: "Warning" })).toHaveLength(icon ? 1 : 0);
  });

  it.each([
    { patientRef: "SC-T003", days: "2", badge: null },
    { patientRef: "SC-T004", days: "3", badge: "No check-in for 3 days" },
    { patientRef: "SC-T005", days: "7", badge: "No check-in for 7 days" },
    { patientRef: "SC-T006", days: "never", badge: "No check-ins yet" },
  ])("days since check-in $days: badge $badge", async ({ patientRef, badge }) => {
    renderWithQueryClient(<PatientsTable />);
    const found = await rowOf(patientRef);

    if (badge) {
      expect(within(found).getByText(badge)).toBeTruthy();
    } else {
      expect(within(found).queryByText(/No check-in/)).toBeNull();
    }
  });
});

describe("Column order (test U4.1)", () => {
  it("puts Open alerts straight after Patient, in the headers and in each row", async () => {
    renderWithQueryClient(<PatientsTable />);
    // Named by the paragraph above it, as tests 17 and 18 find it.
    const table = await screen.findByRole("table", { name: /^Patients by concern/ });

    const headers = within(table)
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers).toEqual(["Patient", "Open alerts", "Name", "Pathway", "Last check-in", "Latest total (out of 30)", "Trend"]);

    const cells = within(await rowOf("SC-T001")).getAllByRole("cell");
    expect(cells[0]?.textContent).toBe("Alert (2)");
    expect(cells[1]?.textContent).toBe("Test Patient SC-T001");
  });
});

describe("Summary line (test U5.4)", () => {
  it("counts the rows with open alerts, the rows with a no-check-in badge, and all rows", async () => {
    renderWithQueryClient(<PatientsTable />);
    await screen.findByRole("table");

    // ROWS: SC-T001 has open alerts; SC-T004 (3 days), SC-T005 (7 days) and
    // SC-T006 (never) show a badge; six patients in all.
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "1 with open alerts",
      "3 with no check-in for 3 days or more",
      "6 patients",
    ]);
  });
});
