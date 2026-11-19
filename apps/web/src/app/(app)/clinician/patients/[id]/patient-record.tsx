"use client";

import { checkInDate } from "@stridecheck/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ResponsesTable } from "@/components/responses-table";
import { ScaleChart } from "@/components/scale-chart";
import { ApiError } from "@/lib/api";
import { usePatientRecord, usePatientResponses } from "@/lib/clinician-api";
import { SCALES } from "@/lib/score-summary";
import { AlertsPanel } from "./alerts-panel";

// /clinician/patients/[id]: one patient's record (SPEC §7): the patientRef in
// the heading, the open alerts, three 30-day charts with text summaries, and
// every check-in. The id comes from the URL in the browser, so nothing is
// fetched until this page is opened.

const CHART_DAYS = 30;

export function PatientRecord() {
  const { id } = useParams<{ id: string }>();
  const today = checkInDate(new Date());
  const record = usePatientRecord(id);
  const responses = usePatientResponses(id);

  const exerciseName = (exerciseId: string) =>
    record.data?.exercisePlan.find((exercise) => exercise.id === exerciseId)?.name ?? exerciseId;

  const unavailable =
    record.error instanceof ApiError && (record.error.status === 403 || record.error.status === 400);

  return (
    <div className="flex flex-col gap-8">
      <p>
        <Link href="/clinician" className="font-medium text-blue-800 underline">
          Back to your patients
        </Link>
      </p>

      {record.isPending && <p role="status">Loading the patient record…</p>}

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
            className="min-h-11 rounded border border-slate-500 px-4 py-2"
          >
            Try again
          </button>
        </div>
      )}

      {record.data && (
        <>
          <div>
            <h1 className="text-2xl font-bold">
              {record.data.patientRef} · {record.data.name}
            </h1>
            <p className="mt-1">{record.data.pathway}</p>
          </div>

          <AlertsPanel patientId={id} />

          <section aria-labelledby="charts-title" className="flex flex-col gap-6">
            <h2 id="charts-title" className="text-xl font-bold">
              Scores over the last {CHART_DAYS} days
            </h2>
            {responses.isPending && <p role="status">Loading check-ins…</p>}
            {responses.isError && <p role="alert">The check-ins could not be loaded.</p>}
            {responses.data &&
              SCALES.map(({ key, name }) => (
                <ScaleChart
                  key={key}
                  title={name}
                  headingId={`chart-${key}`}
                  scale={key}
                  responses={responses.data}
                  today={today}
                  days={CHART_DAYS}
                />
              ))}
          </section>

          <section aria-labelledby="checkins-title" className="flex flex-col gap-3">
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
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
