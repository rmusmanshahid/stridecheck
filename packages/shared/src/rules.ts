// The two alert rules (SPEC §3).
//
// Each function only answers "does this rule fire for this check-in?" with true
// or false. It does not create anything: when a rule fires, the API (S2.3) adds an
// `Alert` row and notifies the clinician.
//
// The numbers are not written here. They come from each rule's row in the
// `AlertRule` table (`params`), so they can change without a code change. The
// seeded values are:
//   SEVERE_ITEM  { threshold: 8 }
//   WORSENING    { delta: 5, window: 7, minPrior: 3 }
//
// Not a rule: the "No check-in for N days" badge is worked out when the clinician
// list is read. It creates no alert.

import { SCALE_LINK_IDS } from "./questionnaire.ts";
import type { ResponseAnswers } from "./questionnaire.ts";

/** SEVERE_ITEM parameters: the score at which a single scale counts as severe. */
export type SevereItemParams = { threshold: number };

/**
 * WORSENING parameters.
 * - `delta`: how far above the recent average today's total must be.
 * - `window`: the most previous totals to average.
 * - `minPrior`: the fewest previous totals needed before the rule can fire.
 */
export type WorseningParams = { delta: number; window: number; minPrior: number };

/**
 * SEVERE_ITEM: fires if any of pain, fatigue or mobility is at or above the
 * threshold. A single bad score is enough; the total does not matter.
 *
 * With `{ threshold: 8 }`:
 * - pain 8, fatigue 0, mobility 0 → fires (8 is "at" the threshold)
 * - pain 7, fatigue 7, mobility 7 → does not fire (none reaches 8)
 */
export function evaluateSevereItem(answers: ResponseAnswers, { threshold }: SevereItemParams): boolean {
  return SCALE_LINK_IDS.some((linkId) => {
    const value = answers[linkId];
    return typeof value === "number" && value >= threshold;
  });
}

/**
 * WORSENING: fires if today's total is at least `delta` above the mean of the
 * previous totals, using at most the most recent `window` of them and only when
 * at least `minPrior` exist. Today's total is never part of the mean, and a total
 * exactly equal to mean + `delta` fires.
 *
 * Step by step:
 * 1. Keep only the newest `window` previous totals.
 * 2. If fewer than `minPrior` are left, stop: not enough history to judge.
 * 3. Average them.
 * 4. Fire if today's total ≥ that average + `delta`.
 *
 * With `{ delta: 5, window: 7, minPrior: 3 }`:
 * - previous [10, 10, 10], today 15 → average 10, 15 ≥ 15 → fires
 * - previous [10, 10, 10], today 14 → 14 < 15 → does not fire
 * - previous [10, 10], today 30 → only 2 previous totals → does not fire
 * - nine previous totals → only the newest seven are averaged
 *
 * The caller (the API) passes `priorTotals` newest first, without today's own
 * response. They are counted by check-ins, not calendar days: a patient who
 * skipped days still has their last seven check-ins used.
 */
export function evaluateWorsening(
  todayTotal: number,
  priorTotals: readonly number[],
  { delta, window, minPrior }: WorseningParams,
): boolean {
  // Step 1: the newest `window` totals (the list is newest first).
  const recent = priorTotals.slice(0, window);
  // Step 2: not enough history. The empty check also stops a division by zero
  // if `minPrior` were ever set to 0.
  if (recent.length === 0 || recent.length < minPrior) {
    return false;
  }
  // Step 3: their average. Step 4: compare; equality fires.
  const mean = recent.reduce((sum, total) => sum + total, 0) / recent.length;
  return todayTotal >= mean + delta;
}
