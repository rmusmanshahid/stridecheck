import { describe, expect, it } from "vitest";
import { summariseScale, summariseScores } from "./score-summary";

const day = (checkInDate: string, pain: number, fatigue: number, mobility: number) => ({
  checkInDate,
  answers: { pain, fatigue, mobility },
});

describe("summariseScores", () => {
  it("compares the latest check-in with the one exactly seven days earlier: up, down and same", () => {
    const summary = summariseScores([
      day("2026-11-17", 4, 5, 3),
      day("2026-11-16", 9, 9, 9), // six days earlier: not used
      day("2026-11-10", 6, 2, 3),
    ]);
    expect(summary).toEqual({
      latestDate: "2026-11-17",
      lines: ["Pain: 4, down from 6 last week.", "Fatigue: 5, up from 2 last week.", "Mobility: 3, same as last week."],
    });
  });

  it("finds the latest check-in whatever the order", () => {
    const summary = summariseScores([day("2026-11-10", 6, 2, 3), day("2026-11-17", 4, 5, 3)]);
    expect(summary.latestDate).toBe("2026-11-17");
  });

  it("says when there is no check-in a week earlier", () => {
    expect(summariseScores([day("2026-11-17", 4, 5, 3), day("2026-11-11", 6, 2, 3)]).lines).toEqual([
      "Pain: 4, no check-in a week earlier to compare.",
      "Fatigue: 5, no check-in a week earlier to compare.",
      "Mobility: 3, no check-in a week earlier to compare.",
    ]);
  });

  it("returns no lines when there are no check-ins", () => {
    expect(summariseScores([])).toEqual({ latestDate: null, lines: [] });
  });

  it("never interprets the scores", () => {
    const text = summariseScores([day("2026-11-17", 9, 0, 5), day("2026-11-10", 1, 8, 5)]).lines.join(" ");
    expect(text).not.toMatch(/better|worse|improv|worsen|good|bad/i);
  });
});

describe("summariseScale", () => {
  it("describes one scale against the check-in exactly seven days earlier", () => {
    const responses = [day("2026-11-17", 4, 5, 3), day("2026-11-16", 9, 9, 9), day("2026-11-10", 6, 2, 3)];
    expect(summariseScale(responses, "pain")).toEqual({ latestDate: "2026-11-17", line: "Pain: 4, down from 6 last week." });
    expect(summariseScale(responses, "fatigue")?.line).toBe("Fatigue: 5, up from 2 last week.");
    expect(summariseScale(responses, "mobility")?.line).toBe("Mobility: 3, same as last week.");
  });

  it("says when there is no check-in a week earlier, and returns null with no check-ins", () => {
    expect(summariseScale([day("2026-11-17", 4, 5, 3)], "pain")?.line).toBe(
      "Pain: 4, no check-in a week earlier to compare.",
    );
    expect(summariseScale([], "pain")).toBeNull();
  });
});
