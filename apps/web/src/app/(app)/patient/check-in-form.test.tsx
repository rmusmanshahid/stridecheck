import { DAILY_REHAB_CHECKIN, checkInDate } from "@stridecheck/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import { CheckInForm } from "./check-in-form";
import { PatientHome, SAVED_MESSAGE } from "./patient-home";

// SPEC §8 test 13: the check-in form, rendered in the patient's page (the
// success message lives there) against the API mocked with MSW.

const PAIN = "How much pain have you had today?";
const FATIGUE = "How tired have you felt today?";
const MOBILITY = "How difficult has it been to move around today?";

const PLAN = [
  { id: "heel-slides", name: "Heel slides", targetPerDay: 3 },
  { id: "quad-sets", name: "Quad sets", targetPerDay: 3 },
  { id: "straight-leg-raises", name: "Straight leg raises", targetPerDay: 2 },
];

let saved: object[] = [];
let posted: unknown[] = [];

setupMswServer(
  http.get(`/api/v1/questionnaires/${DAILY_REHAB_CHECKIN.code}`, () =>
    HttpResponse.json({
      code: DAILY_REHAB_CHECKIN.code,
      version: DAILY_REHAB_CHECKIN.version,
      title: DAILY_REHAB_CHECKIN.title,
      items: DAILY_REHAB_CHECKIN.items,
    }),
  ),
  http.get("/api/v1/patients/me", () =>
    HttpResponse.json({
      patientRef: "SC-T001",
      displayName: "Test Patient",
      pathway: "Test pathway",
      startedAt: "2026-01-01T09:00:00.000Z",
      exercisePlan: PLAN,
    }),
  ),
  // Stateful: after a successful POST, the list includes today's check-in.
  http.get("/api/v1/patients/me/responses", () => HttpResponse.json(saved)),
  http.post("/api/v1/patients/me/responses", async ({ request }) => {
    const answers = (await request.json()) as { pain: number; fatigue: number; mobility: number };
    posted.push(answers);
    const response = {
      id: "response-1",
      submittedAt: new Date().toISOString(),
      checkInDate: checkInDate(new Date()),
      totalScore: answers.pain + answers.fatigue + answers.mobility,
      answers,
    };
    saved = [response, ...saved];
    return HttpResponse.json(response, { status: 201 });
  }),
);

beforeEach(() => {
  saved = [];
  posted = [];
});

const group = (question: string) => screen.getByRole("group", { name: question });

function answer(question: string, value: string) {
  fireEvent.click(within(group(question)).getByRole("radio", { name: value }));
}

async function renderPage() {
  renderWithQueryClient(<PatientHome />);
  return screen.findByRole("button", { name: "Submit check-in" });
}

describe("Check-in form (SPEC §8 test 13)", () => {
  it("submitting with a scale unanswered sends nothing and shows the error summary, focused, with an inline error on each unanswered group", async () => {
    const submit = await renderPage();
    answer(PAIN, "4");

    fireEvent.click(submit);

    const summary = (await screen.findByRole("heading", { name: "There is a problem" })).parentElement!;
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(within(summary).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Choose a fatigue score from 0 to 10",
      "Choose a mobility score from 0 to 10",
    ]);

    for (const [question, error] of [
      [FATIGUE, /Choose a fatigue score from 0 to 10/],
      [MOBILITY, /Choose a mobility score from 0 to 10/],
    ] as const) {
      const inline = within(group(question)).getByText(error);
      expect(group(question).getAttribute("aria-describedby")?.split(" ")).toContain(inline.id);
    }
    expect(within(group(PAIN)).queryByText(/Choose a pain score/)).toBeNull();
    expect(posted).toEqual([]);
  });

  it("submits the right payload: the answers only, exercises in plan order, no total", async () => {
    const submit = await renderPage();
    answer(PAIN, "8");
    answer(FATIGUE, "1");
    answer(MOBILITY, "0");
    // Ticked out of plan order.
    fireEvent.click(screen.getByRole("checkbox", { name: "Straight leg raises" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Heel slides" }));

    fireEvent.click(submit);

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toEqual({ pain: 8, fatigue: 1, mobility: 0, exercises: ["heel-slides", "straight-leg-raises"] });
    expect(Object.keys(posted[0] as object)).not.toContain("totalScore");
  });

  it("shows the success message in a polite live region, moves focus to it, and replaces the form", async () => {
    const submit = await renderPage();
    answer(PAIN, "3");
    answer(FATIGUE, "3");
    answer(MOBILITY, "3");

    fireEvent.click(submit);

    const message = await screen.findByText(SAVED_MESSAGE);
    expect(message.getAttribute("aria-live")).toBe("polite");
    await waitFor(() => expect(document.activeElement).toBe(message));
    await screen.findByRole("heading", { name: "You have checked in today" });
    expect(screen.queryByRole("button", { name: "Submit check-in" })).toBeNull();
  });
});

// Test U2.1: each scale's end labels show under its 0 and 10 tiles, outside
// the radios' labels, so the radios are still named by the bare number.
describe("Score tiles (test U2.1)", () => {
  it("shows the end labels under 0 and 10, and the radios keep their bare numbers as names", () => {
    renderWithQueryClient(<CheckInForm items={[...DAILY_REHAB_CHECKIN.items]} plan={PLAN} onSaved={() => {}} />);

    // A tile's cell: the tile (the radio's label) and, under it, any end label.
    const cell = (radio: HTMLElement) => radio.closest("label")!.parentElement!;

    for (const [question, min, max] of [
      [PAIN, "none", "worst imaginable"],
      [FATIGUE, "not tired", "exhausted"],
      [MOBILITY, "no difficulty", "could not move"],
    ] as const) {
      const zero = within(group(question)).getByRole("radio", { name: "0" });
      const ten = within(group(question)).getByRole("radio", { name: "10" });
      expect(cell(zero).lastElementChild?.textContent).toBe(min);
      expect(cell(ten).lastElementChild?.textContent).toBe(max);
      // No other tile has an end label.
      const five = within(group(question)).getByRole("radio", { name: "5" });
      expect(cell(five).children).toHaveLength(1);
    }
  });
});

// Test U2.2: each exercise shows its daily target beside its checkbox,
// outside its label, so the checkbox is still named by the exercise alone.
describe("Exercise targets (test U2.2)", () => {
  it("shows each exercise's daily target as the checkbox's description, and the checkbox keeps the exercise name", () => {
    const plan = [...PLAN, { id: "ankle-pumps", name: "Ankle pumps", targetPerDay: 1 }];
    renderWithQueryClient(<CheckInForm items={[...DAILY_REHAB_CHECKIN.items]} plan={plan} onSaved={() => {}} />);

    for (const [name, target] of [
      ["Heel slides", "3 times a day"],
      ["Quad sets", "3 times a day"],
      ["Straight leg raises", "2 times a day"],
      ["Ankle pumps", "1 time a day"],
    ] as const) {
      const checkbox = screen.getByRole("checkbox", { name });
      const description = document.getElementById(checkbox.getAttribute("aria-describedby") ?? "");
      expect(description?.textContent).toBe(target);
      expect(checkbox.closest("label")?.contains(description)).toBe(false);
    }
  });
});
