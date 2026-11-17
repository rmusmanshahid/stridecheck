import { describe, expect, it } from "vitest";
import { SCALE_LINK_IDS } from "./questionnaire.ts";
import { evaluateSevereItem, evaluateWorsening } from "./rules.ts";

// SPEC §8 test 2: SEVERE_ITEM fires at 8, not at 7; on any of the three items.
describe("evaluateSevereItem", () => {
  const params = { threshold: 8 };

  it.each(
    SCALE_LINK_IDS.flatMap((linkId) => [
      { linkId, value: 8, fires: true },
      { linkId, value: 7, fires: false },
    ]),
  )("$linkId at $value fires: $fires", ({ linkId, value, fires }) => {
    const answers = { pain: 0, fatigue: 0, mobility: 0, exercises: [], [linkId]: value };
    expect(evaluateSevereItem(answers, params)).toBe(fires);
  });

  it("does not fire when every scale is 7", () => {
    expect(evaluateSevereItem({ pain: 7, fatigue: 7, mobility: 7, exercises: [] }, params)).toBe(false);
  });
});

// SPEC §8 test 3: WORSENING fires with 3 or more prior totals when today ≥ mean + 5;
// not with 2; window truncates to 7; today excluded. Prior totals are newest first.
//
// How to read a row: average the newest seven `priors` (at least three needed),
// add 5, and the rule fires if `today` is at or above that number.
// Example: priors [10, 10, 11] → average 10.33 → line at 15.33 → today 16 fires, 15 does not.
describe("evaluateWorsening", () => {
  const params = { delta: 5, window: 7, minPrior: 3 };

  it.each([
    { name: "fires at exactly mean + delta (priors mean 10, today 15)", today: 15, priors: [10, 10, 10], fires: true },
    { name: "does not fire just under mean + delta (priors mean 10, today 14)", today: 14, priors: [10, 10, 10], fires: false },
    {
      name: "fires above mean + delta when the mean is not whole (mean 10.33, today 16)",
      today: 16,
      priors: [10, 10, 11],
      fires: true,
    },
    {
      name: "does not fire just under mean + delta when the mean is not whole (mean 10.33, today 15)",
      today: 15,
      priors: [10, 10, 11],
      fires: false,
    },
    { name: "fires with more than 3 priors", today: 15, priors: [10, 10, 10, 10], fires: true },
    { name: "does not fire with only 2 priors", today: 30, priors: [10, 10], fires: false },
    { name: "an empty prior list returns false", today: 30, priors: [], fires: false },
    {
      // With today in the mean it would be 13.25, and 17 would be under 18.25.
      name: "today is excluded from the mean (priors mean 12, today 17)",
      today: 17,
      priors: [12, 12, 12],
      fires: true,
    },
    {
      // Newest seven mean 11, so 15 is under 16. All nine (mean 8.56) or only
      // six (mean 10) would both fire.
      name: "nine priors use only the newest seven: just under fires: false",
      today: 15,
      priors: [10, 10, 10, 10, 10, 10, 17, 0, 0],
      fires: false,
    },
    {
      name: "nine priors use only the newest seven: exactly mean + delta fires",
      today: 16,
      priors: [10, 10, 10, 10, 10, 10, 17, 0, 0],
      fires: true,
    },
  ])("$name", ({ today, priors, fires }) => {
    expect(evaluateWorsening(today, priors, params)).toBe(fires);
  });
});
