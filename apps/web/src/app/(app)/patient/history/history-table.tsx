"use client";

import Link from "next/link";
import { ResponsesTable } from "@/components/responses-table";
import { useMyProfile, useMyResponses } from "@/lib/patient-api";

// /patient/history: every check-in, newest first (SPEC §7), in the table the
// clinician's patient record also uses.
export function HistoryTable() {
  const responses = useMyResponses();
  const profile = useMyProfile();

  const exerciseName = (id: string) =>
    profile.data?.exercisePlan.find((exercise) => exercise.id === id)?.name ?? id;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Your check-in history</h1>
      <p>
        <Link href="/patient" className="font-medium text-primary underline">
          Back to today&apos;s check-in
        </Link>
      </p>

      {(responses.isPending || profile.isPending) && <p role="status">Loading your check-ins…</p>}

      {(responses.isError || profile.isError) && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>Your check-ins could not be loaded.</p>
          <button
            type="button"
            onClick={() => {
              void responses.refetch();
              void profile.refetch();
            }}
            className="button-secondary"
          >
            Try again
          </button>
        </div>
      )}

      {responses.data && profile.data && (
        <div className="card">
          {responses.data.length === 0 ? (
            <p>You have no check-ins yet.</p>
          ) : (
            <ResponsesTable
              responses={responses.data}
              caption="Your check-ins, newest first"
              captionId="history-caption"
              exerciseName={exerciseName}
            />
          )}
        </div>
      )}
    </div>
  );
}
