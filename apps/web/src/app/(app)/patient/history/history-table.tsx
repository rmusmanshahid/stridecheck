"use client";

import Link from "next/link";
import { longDate } from "@/lib/dates";
import { useMyProfile, useMyResponses } from "@/lib/patient-api";

// /patient/history: every check-in, newest first (SPEC §7). The table scrolls
// inside its own container on narrow screens, and that container can be
// reached and scrolled with the keyboard.
export function HistoryTable() {
  const responses = useMyResponses();
  const profile = useMyProfile();

  const exerciseName = (id: string) =>
    profile.data?.exercisePlan.find((exercise) => exercise.id === id)?.name ?? id;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Your check-in history</h1>
      <p>
        <Link href="/patient" className="font-medium text-blue-800 underline">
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
            className="min-h-11 rounded border border-slate-500 px-4 py-2"
          >
            Try again
          </button>
        </div>
      )}

      {responses.data && profile.data && responses.data.length === 0 && <p>You have no check-ins yet.</p>}

      {responses.data && profile.data && responses.data.length > 0 && (
        <div role="region" aria-labelledby="history-caption" tabIndex={0} className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption id="history-caption" className="mb-2 text-left font-semibold">
              Your check-ins, newest first
            </caption>
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th scope="col" className="py-2 pr-4">Date</th>
                <th scope="col" className="py-2 pr-4">Pain</th>
                <th scope="col" className="py-2 pr-4">Fatigue</th>
                <th scope="col" className="py-2 pr-4">Mobility</th>
                <th scope="col" className="py-2 pr-4">Total</th>
                <th scope="col" className="py-2 pr-4">Exercises completed</th>
              </tr>
            </thead>
            <tbody>
              {responses.data.map((response) => (
                <tr key={response.id} className="border-b border-slate-300">
                  <th scope="row" className="py-2 pr-4 font-normal whitespace-nowrap">
                    {longDate(response.checkInDate)}
                  </th>
                  <td className="py-2 pr-4">{response.answers.pain}</td>
                  <td className="py-2 pr-4">{response.answers.fatigue}</td>
                  <td className="py-2 pr-4">{response.answers.mobility}</td>
                  <td className="py-2 pr-4">{response.totalScore}</td>
                  <td className="py-2 pr-4">
                    {response.answers.exercises.length === 0
                      ? "None"
                      : response.answers.exercises.map(exerciseName).join(", ")}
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
