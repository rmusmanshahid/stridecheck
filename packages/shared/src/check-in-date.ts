// Formats a moment as its year, month and day on a London wall clock, which is
// GMT in winter and BST (GMT+1) in summer; Intl handles the switch.
const londonDateParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The day a check-in counts for: the calendar date of `submittedAt` in London,
 * as "YYYY-MM-DD". It is stored as `Response.checkInDate`, and the database
 * allows one response per patient per value, which is what "one check-in a day"
 * means.
 *
 * London time, not UTC, so the day matches the patient's clock. The two differ
 * only in summer, late in the evening:
 * - 1 July 2026 at 23:30 UTC is 00:30 on 2 July in London → "2026-07-02"
 * - 15 January 2026 at 23:30 UTC is 23:30 in London too → "2026-01-15"
 */
export function checkInDate(submittedAt: Date): string {
  // Built from the parts rather than a locale's whole date format, so the
  // output is always year-month-day whatever the runtime's locale data.
  const parts = londonDateParts.formatToParts(submittedAt);
  const part = (type: "year" | "month" | "day") => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
