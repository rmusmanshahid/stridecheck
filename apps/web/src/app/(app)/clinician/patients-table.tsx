"use client";

import { checkInDate } from "@stridecheck/shared";
import Link from "next/link";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { WarningIcon } from "@/components/warning-icon";
import { type PatientListRow, type Trend, useMyPatients } from "@/lib/clinician-api";
import { mediumDate } from "@/lib/dates";

// /clinician: the clinician's patients, in the API's concern order (SPEC §4,
// §7). Alerts carry an icon and the word "Alert"; trends carry an arrow and a
// word; no signal relies on colour alone. The table scrolls inside its own
// container on narrow screens. Links to a record do not prefetch it.
//
// U4.1: Open alerts comes straight after Patient, so both show at 390 px
// without scrolling. The table's name is a paragraph above the scrolling area
// rather than a <caption>, which is as wide as the table and so ran off the
// screen on phones. A row with an open alert gets a light red background and
// a red bar on its left edge, as well as the icon and "Alert (n)".
//
// U5.4: a summary line above the table counts, from the list already loaded,
// the patients with open alerts, those whose row shows a no-check-in badge
// (3 days or more, or no check-ins yet), and all patients. It is a list, so
// screen readers read each count on its own; the dots between are drawn in
// CSS and say nothing. On phones the counts stack, without dots, so no line
// starts with what looks like a bullet.

const BADGE_FROM_DAYS = 3;

const TREND_TEXT: Record<Trend, { arrow: string; text: string }> = {
  up: { arrow: "↑", text: "worsening" },
  flat: { arrow: "→", text: "no change" },
  down: { arrow: "↓", text: "improving" },
};

export function AlertCell({ openAlerts }: { openAlerts: number }) {
  if (openAlerts === 0) return <>None</>;
  return (
    <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap text-danger">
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

// The badge under the last check-in, or null when none is due. The summary
// line counts the rows that have one.
function badgeText(row: PatientListRow): string | null {
  if (row.daysSinceCheckIn === null) return "No check-ins yet";
  if (row.daysSinceCheckIn >= BADGE_FROM_DAYS) return `No check-in for ${row.daysSinceCheckIn} days`;
  return null;
}

export function LastCheckInCell({ row }: { row: PatientListRow }) {
  const badge = badgeText(row);
  return (
    <div className="flex flex-col items-start gap-1">
      {row.lastCheckInAt && <span className="whitespace-nowrap">{mediumDate(checkInDate(new Date(row.lastCheckInAt)))}</span>}
      {badge && (
        <span className="rounded border border-warning-border bg-warning-surface px-2 py-0.5 text-sm font-medium whitespace-nowrap text-warning">
          {badge}
        </span>
      )}
    </div>
  );
}

export function PatientsSummary({ rows }: { rows: PatientListRow[] }) {
  const counts = [
    `${rows.filter((row) => row.openAlerts > 0).length} with open alerts`,
    `${rows.filter((row) => badgeText(row) !== null).length} with no check-in for ${BADGE_FROM_DAYS} days or more`,
    `${rows.length} ${rows.length === 1 ? "patient" : "patients"}`,
  ];
  return (
    // On phones one count per line; from `sm` one line, with dots between.
    <ul className="flex flex-col gap-x-2 gap-y-1 sm:flex-row sm:flex-wrap">
      {counts.map((count) => (
        <li
          key={count}
          className="flex items-center gap-2 sm:not-first:before:size-1 sm:not-first:before:rounded-full sm:not-first:before:bg-current"
        >
          {count}
        </li>
      ))}
    </ul>
  );
}

export function PatientsTable() {
  const patients = useMyPatients();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Your patients</h1>

      {patients.isPending && <LoadingPlaceholder label="Loading your patients…" shape="table" />}

      {patients.isError && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>Your patients could not be loaded.</p>
          <button
            type="button"
            onClick={() => void patients.refetch()}
            className="button-secondary"
          >
            Try again
          </button>
        </div>
      )}

      {patients.data && patients.data.length === 0 && <p>You have no assigned patients.</p>}

      {patients.data && patients.data.length > 0 && <PatientsSummary rows={patients.data} />}

      {patients.data && patients.data.length > 0 && (
        <div className="card flex flex-col gap-2">
          <p id="patients-caption" className="font-semibold">
            Patients by concern: open alerts first, then the longest since a check-in
          </p>
          <div role="region" aria-labelledby="patients-caption" tabIndex={0} className="overflow-x-auto">
            <table aria-labelledby="patients-caption" className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-line">
                  <th scope="col" className="py-2 pr-4 pl-3">Patient</th>
                  <th scope="col" className="py-2 pr-4">Open alerts</th>
                  <th scope="col" className="py-2 pr-4">Name</th>
                  <th scope="col" className="py-2 pr-4">Pathway</th>
                  <th scope="col" className="py-2 pr-4">Last check-in</th>
                  <th scope="col" className="py-2 pr-4">Latest total (out of 30)</th>
                  <th scope="col" className="py-2 pr-4">Trend</th>
                </tr>
              </thead>
              <tbody>
                {patients.data.map((row) => {
                  const alerting = row.openAlerts > 0;
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-line align-top ${alerting ? "bg-danger-surface" : ""}`}
                    >
                      {/* The red bar is an inset shadow, so it takes no width
                          and the columns stay in line with the other rows. */}
                      <th
                        scope="row"
                        className={`py-2 pr-4 pl-3 font-normal whitespace-nowrap ${alerting ? "shadow-[inset_4px_0_0_var(--color-danger)]" : ""}`}
                      >
                        <Link
                          href={`/clinician/patients/${row.id}`}
                          prefetch={false}
                          className="font-medium text-primary underline"
                        >
                          {row.patientRef}
                        </Link>
                      </th>
                      <td className="py-2 pr-4">
                        <AlertCell openAlerts={row.openAlerts} />
                      </td>
                      <td className="py-2 pr-4">{row.name}</td>
                      <td className="py-2 pr-4">{row.pathway}</td>
                      <td className="py-2 pr-4">
                        <LastCheckInCell row={row} />
                      </td>
                      <td className="py-2 pr-4">{row.latestTotal ?? "–"}</td>
                      <td className="py-2 pr-4">
                        <TrendCell trend={row.trend} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
