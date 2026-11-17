import { describe, expect, it } from "vitest";
import { SCALE_LINK_IDS } from "./questionnaire.ts";
import { totalScore } from "./scoring.ts";

// SPEC §8 test 1: totalScore sums the three items; rejects out-of-range and missing values.
describe("totalScore", () => {
  it.each([
    {
      name: "sums pain, fatigue and mobility",
      answers: { pain: 4, fatigue: 6, mobility: 3, exercises: ["heel-slides", "quad-sets"] },
      expected: 13,
    },
    { name: "lower boundary: every scale 0", answers: { pain: 0, fatigue: 0, mobility: 0, exercises: [] }, expected: 0 },
    {
      name: "upper boundary: every scale 10",
      answers: { pain: 10, fatigue: 10, mobility: 10, exercises: [] },
      expected: 30,
    },
  ])("$name", ({ answers, expected }) => {
    expect(totalScore(answers)).toBe(expected);
  });

  const rejections = SCALE_LINK_IDS.flatMap((linkId) => [
    { linkId, value: 11, label: "11" },
    { linkId, value: -1, label: "-1" },
    { linkId, value: 4.5, label: "4.5" },
    { linkId, value: undefined, label: "a missing answer" },
  ]);

  it.each(rejections)("rejects $label for $linkId, naming the item but not the value", ({ linkId, value }) => {
    const answers: Record<string, number> = { pain: 4, fatigue: 6, mobility: 3 };
    if (value === undefined) {
      delete answers[linkId];
    } else {
      answers[linkId] = value;
    }

    let message = "";
    try {
      totalScore(answers);
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain(linkId);
    if (value !== undefined) {
      expect(message).not.toContain(String(value));
    }
  });
});
