// An exercise's daily target in words, "3 times a day" or "1 time a day", as
// the patient's exercise plan and the check-in form both show it (U2.2).
export function dailyTarget(targetPerDay: number): string {
  return `${targetPerDay} ${targetPerDay === 1 ? "time" : "times"} a day`;
}
