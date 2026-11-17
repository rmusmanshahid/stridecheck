import { checkInDate } from "@stridecheck/shared";
import { prisma } from "../lib/db.ts";

// The clinician's patient list (SPEC §4), sorted by concern. Only patients
// assigned to the signed-in clinician are read: ownership is part of the
// query's where clause, so another clinician's patients are never loaded.

export type Trend = "up" | "down" | "flat";

export type PatientListRow = {
  id: string;
  patientRef: string;
  name: string;
  pathway: string;
  lastCheckInAt: string | null; // ISO timestamp of the latest check-in
  latestTotal: number | null;
  trend: Trend | null; // latest total against the previous one; "up" is worse
  openAlerts: number;
  daysSinceCheckIn: number | null; // London calendar days; null if never
};

const DAY_MS = 24 * 60 * 60 * 1000;
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

// Whole London days from `from` to `to`, both "YYYY-MM-DD".
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

// The latest total against the one before it. Higher is worse on every
// scale, so "up" means worsening. Null with fewer than two check-ins.
export function trendOf(latest: number | undefined, previous: number | undefined): Trend | null {
  if (latest === undefined || previous === undefined) return null;
  if (latest > previous) return "up";
  if (latest < previous) return "down";
  return "flat";
}

const TREND_ORDER: Record<Trend, number> = { up: 0, flat: 1, down: 2 };

// Concern order (SPEC §4): open alerts, most first; then days since the last
// check-in, most first, with never-checked-in counting as the most; then the
// latest total, highest first; then trend, worsening before flat before
// improving (no trend last); then patientRef, so the order is always the same.
export function compareByConcern(a: PatientListRow, b: PatientListRow): number {
  if (a.openAlerts !== b.openAlerts) return b.openAlerts - a.openAlerts;
  const daysA = a.daysSinceCheckIn ?? Number.POSITIVE_INFINITY;
  const daysB = b.daysSinceCheckIn ?? Number.POSITIVE_INFINITY;
  if (daysA !== daysB) return daysA > daysB ? -1 : 1;
  const totalA = a.latestTotal ?? -1;
  const totalB = b.latestTotal ?? -1;
  if (totalA !== totalB) return totalB - totalA;
  const trendA = a.trend ? TREND_ORDER[a.trend] : 3;
  const trendB = b.trend ? TREND_ORDER[b.trend] : 3;
  if (trendA !== trendB) return trendA - trendB;
  return a.patientRef.localeCompare(b.patientRef);
}

export async function listAssignedPatients(clinicianUserId: string, now = new Date()): Promise<PatientListRow[]> {
  const today = checkInDate(now);
  const profiles = await prisma.patientProfile.findMany({
    where: { clinicianUserId },
    select: {
      id: true,
      patientRef: true,
      pathway: true,
      user: { select: { displayName: true } },
      responses: {
        orderBy: { checkInDate: "desc" },
        take: 2,
        select: { submittedAt: true, checkInDate: true, totalScore: true },
      },
      _count: { select: { alerts: { where: { status: "OPEN" } } } },
    },
  });

  const rows = profiles.map((profile): PatientListRow => {
    const [latest, previous] = profile.responses;
    return {
      id: profile.id,
      patientRef: profile.patientRef,
      name: profile.user.displayName,
      pathway: profile.pathway,
      lastCheckInAt: latest ? latest.submittedAt.toISOString() : null,
      latestTotal: latest ? latest.totalScore : null,
      trend: trendOf(latest?.totalScore, previous?.totalScore),
      openAlerts: profile._count.alerts,
      daysSinceCheckIn: latest ? daysBetween(dateOnly(latest.checkInDate), today) : null,
    };
  });
  return rows.sort(compareByConcern);
}
