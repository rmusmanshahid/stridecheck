import { describe, expect, it } from "vitest";
import { alertDays } from "./alert-days";

// Test U3.2: the days marked on the patient record's 30-day charts.

const TODAY = "2026-11-24";
const open = (checkInDate: string) => ({ status: "OPEN" as const, checkInDate });

describe("alertDays (test U3.2)", () => {
  it("marks the days of open alerts inside the window, today and the first day included", () => {
    // 30 days up to 24 November start on 26 October.
    expect(alertDays([open("2026-11-24"), open("2026-11-10"), open("2026-10-26")], TODAY, 30)).toEqual(
      new Set(["2026-11-24", "2026-11-10", "2026-10-26"]),
    );
  });

  it("leaves out alerts older than the window", () => {
    expect(alertDays([open("2026-10-25"), open("2026-11-20")], TODAY, 30)).toEqual(new Set(["2026-11-20"]));
  });

  it("leaves out acknowledged alerts", () => {
    expect(alertDays([{ status: "ACKNOWLEDGED", checkInDate: "2026-11-20" }], TODAY, 30)).toEqual(new Set());
  });

  it("marks a day with two alerts once", () => {
    expect([...alertDays([open("2026-11-24"), open("2026-11-24")], TODAY, 30)]).toEqual(["2026-11-24"]);
  });
});
