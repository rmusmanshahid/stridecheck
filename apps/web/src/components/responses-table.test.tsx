import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { addDays, mediumDate } from "@/lib/dates";
import { type ResponseRow, ResponsesTable } from "./responses-table";

// Test U5.5: a long check-in table (the history and the record) shows the
// newest 14 check-ins, then all of them after "Show all", with keyboard focus
// on the first row that was hidden.

const TODAY = "2026-11-25";

// `count` daily check-ins, newest first, as the API sends them.
const checkIns = (count: number): ResponseRow[] =>
  Array.from({ length: count }, (_, index) => {
    const checkInDate = addDays(TODAY, -index);
    return {
      id: `response-${checkInDate}`,
      checkInDate,
      totalScore: 12,
      answers: { pain: 4, fatigue: 4, mobility: 4, exercises: [] },
    };
  });

const renderTable = (count: number) =>
  render(
    <ResponsesTable
      responses={checkIns(count)}
      caption="Test check-ins, newest first"
      captionId="test-caption"
      exerciseName={(id) => id}
    />,
  );

describe("Show all on long check-in tables (test U5.5)", () => {
  it("shows the newest 14 check-ins, then all of them after the button, with focus on the first new row", () => {
    renderTable(20);
    const table = screen.getByRole("table", { name: "Test check-ins, newest first" });
    const first = within(table).getAllByRole("rowheader");
    expect(first).toHaveLength(14);
    expect(first[0]?.textContent).toBe(mediumDate(TODAY));

    fireEvent.click(screen.getByRole("button", { name: "Show all 20 check-ins" }));

    const all = within(table).getAllByRole("rowheader");
    expect(all).toHaveLength(20);
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
    expect(all[14]?.textContent).toBe(mediumDate(addDays(TODAY, -14)));
    expect(document.activeElement).toBe(all[14]);
  });

  it("has no button with 14 check-ins or fewer", () => {
    renderTable(14);

    expect(screen.getAllByRole("rowheader")).toHaveLength(14);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
