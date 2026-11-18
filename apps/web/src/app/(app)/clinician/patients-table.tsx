"use client";

import { checkInDate } from "@stridecheck/shared";
import Link from "next/link";
import { type PatientListRow, type Trend, useMyPatients } from "@/lib/clinician-api";
import { mediumDate } from "@/lib/dates";

// /clinician: the clinician's patients, in the API's concern order (SPEC §4,
// §7). Alerts carry an icon and the word "Alert"; trends carry an arrow and a
// word; no signal relies on colour alone. The table scrolls inside its own
// container on narrow screens. Links to a record do not prefetch it.

const BADGE_FROM_DAYS = 3;

const TREND_TEXT: Record<Trend, { arrow: string; text: string }> = {
  up: { arrow: "↑", text: "worsening" },
  flat: { arrow: "→", text: "no change" },
  down: { arrow: "↓", text: "improving" },
};

export function WarningIcon() {
  return (
    <svg role="img" aria-label="Warning" viewBox="0 0 20 20" className="h-5 w-5 shrink-0 fill-current">
      <path d="M10 1.5 19 18H1L10 1.5Zm-1 6v5h2v-5H9Zm0 6.5v2h2v-2H9Z" />
    </svg>
  );
}

export function AlertCell({ openAlerts }: { openAlerts: number }) {
  if (openAlerts === 0) return <>None</>;
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-red-800">
      <WarningIcon />
      Alert ({openAlerts})
    </span>
  );
}

export function TrendCell({ trend }: { trend: Trend | null }) {
  if (!trend) return <>No trend yet</>;
  const { arrow, text } = TREND_TEXT[trend];
  return (
    <span className="whitespace-nowrap">
      <span aria-hidden="true">{arrow}</span> {text}
    </span>
  );
}

export function LastCheckInCell({ row }: { row: PatientListRow }) {
  const badge =
    row.daysSinceCheckIn === null
      ? "No check-ins yet"
      : row.daysSinceCheckIn >= BADGE_FROM_DAYS
        ? `No check-in for ${row.daysSinceCheckIn} days`
        : null;
  return (
    <div className="flex flex-col items-start gap-1">
      {row.lastCheckInAt && <span className="whitespace-nowrap">{mediumDate(checkInDate(new Date(row.lastCheckInAt)))}</span>}
      {badge && (
        <span className="rounded border border-amber-800 bg-amber-50 px-2 py-0.5 text-sm font-medium whitespace-nowrap text-amber-900">
          {badge}
        </span>
      )}
    </div>
  );
}

export function PatientsTable() {
  const patients = useMyPatients();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Your patients</h1>

      {patients.isPending && <p role="status">Loading your patients…</p>}

      {patients.isError && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>Your patients could not be loaded.</p>
          <button
            type="button"
            onClick={() => void patients.refetch()}
            className="min-h-11 rounded border border-slate-500 px-4 py-2"
          >
            Try again
          </button>
        </div>
      )}

      {patients.data && patients.data.length === 0 && <p>You have no assigned patients.</p>}

      {patients.data && patients.data.length > 0 && (
        <div role="region" aria-labelledby="patients-caption" tabIndex={0} className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption id="patients-caption" className="mb-2 text-left font-semibold">
              Patients by concern: open alerts first, then the longest since a check-in
            </caption>
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th scope="col" className="py-2 pr-4">Patient</th>
                <th scope="col" className="py-2 pr-4">Name</th>
                <th scope="col" className="py-2 pr-4">Pathway</th>
                <th scope="col" className="py-2 pr-4">Last check-in</th>
                <th scope="col" className="py-2 pr-4">Latest total</th>
                <th scope="col" className="py-2 pr-4">Trend</th>
                <th scope="col" className="py-2 pr-4">Open alerts</th>
              </tr>
            </thead>
            <tbody>
              {patients.data.map((row) => (
                <tr key={row.id} className="border-b border-slate-300 align-top">
                  <th scope="row" className="py-2 pr-4 font-normal whitespace-nowrap">
                    <Link
                      href={`/clinician/patients/${row.id}`}
                      prefetch={false}
                      className="font-medium text-blue-800 underline"
                    >
                      {row.patientRef}
                    </Link>
                  </th>
                  <td className="py-2 pr-4">{row.name}</td>
                  <td className="py-2 pr-4">{row.pathway}</td>
                  <td className="py-2 pr-4">
                    <LastCheckInCell row={row} />
                  </td>
                  <td className="py-2 pr-4">{row.latestTotal ?? "–"}</td>
                  <td className="py-2 pr-4">
                    <TrendCell trend={row.trend} />
                  </td>
                  <td className="py-2 pr-4">
                    <AlertCell openAlerts={row.openAlerts} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
