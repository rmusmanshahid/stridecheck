import { addDays } from "./dates";

// The days to mark on the patient record's charts (U3.2): the check-in dates
// of the patient's open alerts that fall inside a chart's window, the `days`
// days up to and including `today`. Acknowledged alerts are left out, and a
// day with two alerts is one date. The alerts panel lists the same alerts in
// text, so the marks add nothing a screen reader user misses.

type DatedAlert = { status: "OPEN" | "ACKNOWLEDGED"; checkInDate: string };

export function alertDays(alerts: readonly DatedAlert[], today: string, days: number): Set<string> {
  const firstDay = addDays(today, -(days - 1));
  return new Set(
    alerts
      .filter((alert) => alert.status === "OPEN" && alert.checkInDate >= firstDay && alert.checkInDate <= today)
      .map((alert) => alert.checkInDate),
  );
}
