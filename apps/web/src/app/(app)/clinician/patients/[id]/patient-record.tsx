"use client";

import { checkInDate } from "@stridecheck/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { ResponsesTable } from "@/components/responses-table";
import { ScaleChart } from "@/components/scale-chart";
import { alertDays } from "@/lib/alert-days";
import { ApiError } from "@/lib/api";
import { ALERT_MARKER_COLOR } from "@/lib/chart-colors";
import { useOpenAlerts, usePatientRecord, usePatientResponses } from "@/lib/clinician-api";
import { longDate } from "@/lib/dates";
import { dailyTarget } from "@/lib/exercise-target";
import { SCALES } from "@/lib/score-summary";
import { AlertsPanel } from "./alerts-panel";

// /clinician/patients/[id]: one patient's record (SPEC §7): the patientRef in
// the heading, a summary with the start date and exercise plan (U5.3), the
// open alerts, three 30-day charts with text summaries, and every check-in. The id comes from the URL in the browser, so nothing is
// fetched until this page is opened.

const CHART_DAYS = 30;

export function PatientRecord() {
  const { id } = useParams<{ id: string }>();
  const today = checkInDate(new Date());
  const record = usePatientRecord(id);
  const responses = usePatientResponses(id);
  // The same query as the alerts panel's, so no second request; when an alert
  // is acknowledged its day loses its diamond at once.
  const openAlerts = useOpenAlerts(id);
  const markedDates = alertDays(openAlerts.data ?? [], today, CHART_DAYS);
  // The check-ins that raised an open alert, marked "Alert" in the table (U4.2).
  const alertResponseIds = new Set((openAlerts.data ?? []).map((alert) => alert.responseId));
  // Each check-in's scores, for the alerts panel to show (U5.2).
  const scoresByResponse = new Map((responses.data ?? []).map((response) => [response.id, response.answers]));

  const exerciseName = (exerciseId: string) =>
    record.data?.exercisePlan.find((exercise) => exercise.id === exerciseId)?.name ?? exerciseId;

  const unavailable =
    record.error instanceof ApiError && (record.error.status === 403 || record.error.status === 400);

  return (
    <div className="flex flex-col gap-8">
      <p>
        <Link href="/clinician" className="font-medium text-primary underline">
          Back to your patients
        </Link>
      </p>

      {record.isPending && <LoadingPlaceholder label="Loading the patient record…" shape="page" />}

      {unavailable && (
        <div role="alert">
          <h1 className="text-2xl font-bold">Patient record not available</h1>
          <p className="mt-2">This patient is not assigned to you, or the record does not exist.</p>
        </div>
      )}

      {record.isError && !unavailable && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>The patient record could not be loaded.</p>
          <button
            type="button"
            onClick={() => void record.refetch()}
            className="button-secondary"
          >
            Try again
          </button>
        </div>
      )}

      {record.data && (
        <>
          {/* The tab title names the patient by patientRef only (U1.4). The
              page's metadata title, "Patient record · StrideCheck", stays as
              the fallback while the record loads: React 19 puts a <title>
              rendered here in front of the first <title> in <head>, so this
              one is the document's title while the record is shown, and is
              removed when the record goes. */}
          <title>{`${record.data.patientRef} · Patient record · StrideCheck`}</title>
          <div className="flex flex-col gap-3">
            <h1 className="text-2xl font-bold">
              {record.data.patientRef} · {record.data.name}
            </h1>
            {/* The summary (U5.3): the pathway, the start date (the London
                date of startedAt) and the exercise plan, all from the record
                already loaded, in a short labelled list rather than a card,
                so Open alerts stays near the top. */}
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
              <dt className="font-semibold">Pathway</dt>
              <dd>{record.data.pathway}</dd>
              <dt className="font-semibold">Started</dt>
              <dd>{longDate(checkInDate(new Date(record.data.startedAt)))}</dd>
              <dt className="font-semibold">Exercise plan</dt>
              <dd>
                {record.data.exercisePlan.length === 0 ? (
                  "No exercises in the plan."
                ) : (
                  <ul className="flex flex-col gap-1">
                    {record.data.exercisePlan.map((exercise) => (
                      <li key={exercise.id}>
                        {exercise.name}: {dailyTarget(exercise.targetPerDay)}
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </dl>
          </div>

          <AlertsPanel patientId={id} scoresByResponse={scoresByResponse} />

          <section aria-labelledby="charts-title" className="card flex flex-col gap-6">
            <div className="flex flex-col gap-1">
              <h2 id="charts-title" className="text-xl font-bold">
                Scores over the last {CHART_DAYS} days
              </h2>
              {/* The key to the diamonds (U3.2), only when a day is marked. */}
              {responses.data && markedDates.size > 0 && (
                <p className="flex items-center gap-2 text-sm text-muted">
                  <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0">
                    <path d="M6 0 12 6 6 12 0 6Z" fill={ALERT_MARKER_COLOR} />
                  </svg>
                  A diamond marks a day with an open alert; the alerts are listed under Open alerts.
                </p>
              )}
            </div>
            {responses.isPending && <LoadingPlaceholder label="Loading check-ins…" shape="charts" />}
            {responses.isError && <p role="alert">The check-ins could not be loaded.</p>}
            {/* Three across from 1024 px, stacked below (U3.2). */}
            {responses.data && (
              <div className="grid gap-6 lg:grid-cols-3">
                {SCALES.map(({ key, name }) => (
                  <ScaleChart
                    key={key}
                    title={name}
                    headingId={`chart-${key}`}
                    scale={key}
                    responses={responses.data}
                    today={today}
                    days={CHART_DAYS}
                    markedDates={markedDates}
                  />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="checkins-title" className="card flex flex-col gap-3">
            <h2 id="checkins-title" className="text-xl font-bold">
              Check-ins
            </h2>
            {responses.data && responses.data.length === 0 && <p>No check-ins yet.</p>}
            {responses.data && responses.data.length > 0 && (
              <ResponsesTable
                responses={responses.data}
                caption={`${record.data.patientRef} check-ins, newest first`}
                captionId="record-caption"
                exerciseName={exerciseName}
                fhirHref={(responseId) => `/api/v1/fhir/QuestionnaireResponse/${responseId}`}
                alertResponseIds={alertResponseIds}
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
