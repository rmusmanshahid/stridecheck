import { DAILY_REHAB_CHECKIN, SCALE_LINK_IDS } from "./questionnaire.ts";
import type { IntegerItem, ResponseAnswers, ScaleLinkId } from "./questionnaire.ts";

// Looks up a scale's definition (for its min and max) in the v1 questionnaire.
// Throws only if the constant itself has been edited and lost the item.
function scaleItem(linkId: ScaleLinkId): IntegerItem {
  const item = DAILY_REHAB_CHECKIN.items.find((candidate) => candidate.linkId === linkId);
  if (item?.type !== "integer") {
    throw new Error(`No integer item ${linkId} in ${DAILY_REHAB_CHECKIN.code}`);
  }
  return item;
}

/**
 * The day's total: pain + fatigue + mobility, from 0 to 30. Higher is worse.
 * Exercises do not count. The total is stored as `Response.totalScore` and is
 * what the WORSENING rule compares from day to day.
 *
 * Throws if any of the three scales is missing, or is not a whole number within
 * its range (0 to 10). The error message names the question but never the value,
 * because answers must not reach logs or error responses.
 *
 * @example totalScore({ pain: 4, fatigue: 6, mobility: 3, exercises: [] }) // 13
 * @example totalScore({ pain: 11, fatigue: 6, mobility: 3, exercises: [] }) // throws "pain must be an integer from 0 to 10"
 */
export function totalScore(answers: ResponseAnswers): number {
  let total = 0;
  for (const linkId of SCALE_LINK_IDS) {
    const { min, max } = scaleItem(linkId);
    const value = answers[linkId];
    if (value === undefined) {
      throw new Error(`Missing answer for ${linkId}`);
    }
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
      throw new RangeError(`${linkId} must be an integer from ${min} to ${max}`);
    }
    total += value;
  }
  return total;
}
