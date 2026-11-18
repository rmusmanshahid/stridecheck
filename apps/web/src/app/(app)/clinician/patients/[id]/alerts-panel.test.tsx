import { fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { PatientAlert } from "@/lib/clinician-api";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import { ACKNOWLEDGE_MESSAGES, AlertsPanel } from "./alerts-panel";

// SPEC §8 test 15: the alerts panel on a patient's record, against the API
// mocked with MSW. The open-alerts list is stateful: an acknowledged alert
// leaves it, as on the server.

const PATIENT_ID = "11111111-1111-4111-8111-111111111111";

const alert = (id: string, ruleCode: PatientAlert["ruleCode"], checkInDate: string): PatientAlert => ({
  id,
  ruleCode,
  status: "OPEN",
  createdAt: `${checkInDate}T11:00:00.000Z`,
  responseId: `response-${id}`,
  checkInDate,
  totalScore: 14,
  acknowledgedAt: null,
});

const SEVERE = alert("alert-1", "SEVERE_ITEM", "2026-11-17");
const WORSENING = alert("alert-2", "WORSENING", "2026-11-16");

let open: PatientAlert[] = [];
let acknowledgeCalls: string[] = [];

const server = setupMswServer(
  http.get(`/api/v1/patients/${PATIENT_ID}/alerts`, () => HttpResponse.json(open)),
  http.post("/api/v1/alerts/:id/acknowledge", ({ params }) => {
    const id = String(params["id"]);
    acknowledgeCalls.push(id);
    const acknowledged = open.find((candidate) => candidate.id === id)!;
    open = open.filter((candidate) => candidate.id !== id);
    return HttpResponse.json({ ...acknowledged, status: "ACKNOWLEDGED", acknowledgedAt: new Date().toISOString() });
  }),
);

beforeEach(() => {
  open = [SEVERE, WORSENING];
  acknowledgeCalls = [];
});

// Matched while idle ("Acknowledge …") and while the request is in flight ("Acknowledging …").
const severeButton = () => screen.queryByRole("button", { name: /^Acknowledg(e|ing) severe score alert from / });
const worseningButton = () => screen.queryByRole("button", { name: /^Acknowledge worsening total alert from / });

describe("Alerts panel (SPEC §8 test 15)", () => {
  it("Acknowledge calls the API for that alert and removes its row", async () => {
    renderWithQueryClient(<AlertsPanel patientId={PATIENT_ID} />);
    await waitFor(() => expect(severeButton()).not.toBeNull());
    expect(severeButton()!.getAttribute("aria-label")).toMatch(/^Acknowledge severe score alert from \S/);

    fireEvent.click(severeButton()!);

    await screen.findByText(/^Severe score alert from .+ acknowledged\.$/);
    expect(acknowledgeCalls).toEqual(["alert-1"]);
    await waitFor(() => expect(severeButton()).toBeNull());
    expect(worseningButton()).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(worseningButton()));
  });

  it("on a 409 says the alert was already acknowledged and removes the row once the list refreshes", async () => {
    server.use(
      http.post("/api/v1/alerts/:id/acknowledge", ({ params }) => {
        const id = String(params["id"]);
        acknowledgeCalls.push(id);
        // Someone else acknowledged it first.
        open = open.filter((candidate) => candidate.id !== id);
        return HttpResponse.json(
          { error: { code: "ALREADY_ACKNOWLEDGED", message: "This alert has already been acknowledged", details: [] } },
          { status: 409 },
        );
      }),
    );
    renderWithQueryClient(<AlertsPanel patientId={PATIENT_ID} />);
    await waitFor(() => expect(severeButton()).not.toBeNull());

    fireEvent.click(severeButton()!);

    expect((await screen.findByRole("alert")).textContent).toBe(ACKNOWLEDGE_MESSAGES.already);
    await waitFor(() => expect(severeButton()).toBeNull());
    expect(acknowledgeCalls).toEqual(["alert-1"]);
    expect(worseningButton()).not.toBeNull();
  });
});
