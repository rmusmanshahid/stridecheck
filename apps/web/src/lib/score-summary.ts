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

// Compares the latest check-in with the one exactly seven days before it.
export function summariseScores(responses: readonly Scored[]): ScoreSummary {
  const latest = responses.reduce<Scored | undefined>(
    (newest, response) => (!newest || response.checkInDate > newest.checkInDate ? response : newest),
    undefined,
  );
  if (!latest) return { latestDate: null, lines: [] };

  const weekEarlier = responses.find((response) => response.checkInDate === addDays(latest.checkInDate, -7));
  const lines = SCALES.map(({ key, name }) => {
    const now = latest.answers[key];
    if (!weekEarlier) return `${name}: ${now}, no check-in a week earlier to compare.`;
    const then = weekEarlier.answers[key];
    if (now > then) return `${name}: ${now}, up from ${then} last week.`;
    if (now < then) return `${name}: ${now}, down from ${then} last week.`;
    return `${name}: ${now}, same as last week.`;
  });
  return { latestDate: latest.checkInDate, lines };
}
