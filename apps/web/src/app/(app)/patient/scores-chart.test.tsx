import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CheckIn } from "@/lib/patient-api";
import { ScoresChart } from "./scores-chart";

// Test U3.1: the patient's scores are three 14-day charts, one per scale, in
// the order Pain, Fatigue, Mobility, each with its own text summary under it.
// Recharts draws nothing in jsdom; the headings and summaries are HTML.

const TODAY = "2026-11-24";

const checkIn = (checkInDate: string, pain: number, fatigue: number, mobility: number): CheckIn => ({
  id: `response-${checkInDate}`,
  submittedAt: `${checkInDate}T09:00:00.000Z`,
  checkInDate,
  totalScore: pain + fatigue + mobility,
  answers: { pain, fatigue, mobility, exercises: [] },
});

describe("Patient scores charts (test U3.1)", () => {
  it("shows one chart per scale, Pain, Fatigue and Mobility in that order, each with its own summary", () => {
    render(<ScoresChart responses={[checkIn("2026-11-24", 4, 2, 7), checkIn("2026-11-17", 6, 2, 5)]} today={TODAY} />);

    const section = screen.getByRole("region", { name: "Your scores over the last 14 days" });
    expect(within(section).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "Pain",
      "Fatigue",
      "Mobility",
    ]);

    for (const [name, line] of [
      ["Pain", "Pain: 4, down from 6 last week."],
      ["Fatigue", "Fatigue: 2, same as last week."],
      ["Mobility", "Mobility: 7, up from 5 last week."],
    ] as const) {
      const chart = within(section).getByRole("region", { name });
      expect(chart.textContent).toContain(line);
      // Each summary sits with its own chart only.
      for (const other of ["Pain", "Fatigue", "Mobility"].filter((scale) => scale !== name)) {
        expect(chart.textContent).not.toContain(`${other}:`);
      }
    }
  });
});
