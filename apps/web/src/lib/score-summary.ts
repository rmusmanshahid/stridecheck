import { addDays } from "./dates";

// The text alternative to the scores chart (SPEC §7), e.g. "Pain: 4, down from
// 6 last week." It describes the numbers only: "up from", "down from" or
// "same as", never "better" or "worse" (patients get no interpretation).

export type ScaleKey = "pain" | "fatigue" | "mobility";

export const SCALES: { key: ScaleKey; name: string }[] = [
  { key: "pain", name: "Pain" },
  { key: "fatigue", name: "Fatigue" },
  { key: "mobility", name: "Mobility" },
];

type Scored = { checkInDate: string; answers: Record<ScaleKey, number> };

export type ScoreSummary = { latestDate: string | null; lines: string[] };

// The latest check-in, and the one exactly seven days before it if any.
function latestAndWeekEarlier(responses: readonly Scored[]): { latest?: Scored; weekEarlier?: Scored } {
  const latest = responses.reduce<Scored | undefined>(
    (newest, response) => (!newest || response.checkInDate > newest.checkInDate ? response : newest),
    undefined,
  );
  if (!latest) return {};
  const weekEarlier = responses.find((response) => response.checkInDate === addDays(latest.checkInDate, -7));
  return { latest, weekEarlier };
}

function describe(name: string, key: ScaleKey, latest: Scored, weekEarlier: Scored | undefined): string {
  const now = latest.answers[key];
  if (!weekEarlier) return `${name}: ${now}, no check-in a week earlier to compare.`;
  const then = weekEarlier.answers[key];
  if (now > then) return `${name}: ${now}, up from ${then} last week.`;
  if (now < then) return `${name}: ${now}, down from ${then} last week.`;
  return `${name}: ${now}, same as last week.`;
}

// All three scales: compares the latest check-in with the one exactly seven
// days before it.
export function summariseScores(responses: readonly Scored[]): ScoreSummary {
  const { latest, weekEarlier } = latestAndWeekEarlier(responses);
  if (!latest) return { latestDate: null, lines: [] };
  return { latestDate: latest.checkInDate, lines: SCALES.map(({ key, name }) => describe(name, key, latest, weekEarlier)) };
}

// One scale, in the same words, for a single-scale chart (the clinician's
// patient record). Null when there are no check-ins.
export function summariseScale(
  responses: readonly Scored[],
  key: ScaleKey,
): { latestDate: string; line: string } | null {
  const { latest, weekEarlier } = latestAndWeekEarlier(responses);
  if (!latest) return null;
  const name = SCALES.find((scale) => scale.key === key)?.name ?? key;
  return { latestDate: latest.checkInDate, line: describe(name, key, latest, weekEarlier) };
}
