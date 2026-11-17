"use client";

import { checkInDate } from "@stridecheck/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EmergencyBanner } from "@/components/emergency-banner";
import { addDays } from "@/lib/dates";
import { useMyProfile, useMyResponses, useQuestionnaire } from "@/lib/patient-api";
import { CheckInForm } from "./check-in-form";
import { ScoresChart } from "./scores-chart";

export const SAVED_MESSAGE = "Thank you. Your check-in for today is saved.";

// /patient: today's check-in (or a note that it is done), the 14-day chart
// with its text summary, and the exercise plan. Patients see no alerts and no
// interpretation of their scores.
export function PatientHome() {
  // "Today" is the London date from the shared helper, the same one the API
  // stores, so the browser and the server agree on whether today is done.
  const today = checkInDate(new Date());
  // Three weeks back: the chart shows 14 days, and its summary compares the
  // latest check-in with the one seven days before it.
  const questionnaire = useQuestionnaire();
  const profile = useMyProfile();
  const responses = useMyResponses(addDays(today, -20));

  const [saved, setSaved] = useState(false);
  const savedRef = useRef<HTMLParagraphElement>(null);

  // The form is replaced once the new check-in arrives, so move focus to the
  // confirmation rather than leaving it on a button that disappears. Done in
  // an effect, once the message is rendered: an empty message is hidden and
  // cannot take focus.
  useEffect(() => {
    if (saved) savedRef.current?.focus();
  }, [saved]);

  function onSaved() {
    setSaved(true);
  }

  const loading = questionnaire.isPending || profile.isPending || responses.isPending;
  const failed = questionnaire.isError || profile.isError || responses.isError;
  const checkedInToday = responses.data?.some((response) => response.checkInDate === today) ?? false;

  return (
    <div className="flex flex-col gap-8">
      <EmergencyBanner />
      <h1 className="text-2xl font-bold">Today&apos;s check-in</h1>

      {/* Always in the page, so screen readers announce the message when it appears. */}
      <p ref={savedRef} tabIndex={-1} aria-live="polite" className="font-medium empty:hidden">
        {saved ? SAVED_MESSAGE : ""}
      </p>

      {loading && <p role="status">Loading your check-in…</p>}

      {failed && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>Your check-in could not be loaded.</p>
          <button
            type="button"
            onClick={() => {
              void questionnaire.refetch();
              void profile.refetch();
              void responses.refetch();
            }}
            className="min-h-11 rounded border border-slate-500 px-4 py-2"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !failed && questionnaire.data && profile.data && responses.data && (
        <>
          {checkedInToday ? (
            <section aria-labelledby="done-title">
              <h2 id="done-title" className="text-xl font-bold">
                You have checked in today
              </h2>
              <p className="mt-1">You can check in again tomorrow.</p>
            </section>
          ) : (
            <CheckInForm items={questionnaire.data.items} plan={profile.data.exercisePlan} onSaved={onSaved} />
          )}

          <p>
            <Link href="/patient/history" className="font-medium text-blue-800 underline">
              See all your check-ins
            </Link>
          </p>

          <ScoresChart responses={responses.data} today={today} />

          <section aria-labelledby="plan-title" className="flex flex-col gap-2">
            <h2 id="plan-title" className="text-xl font-bold">
              Your exercise plan
            </h2>
            {profile.data.exercisePlan.length === 0 ? (
              <p>There are no exercises in your plan.</p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {profile.data.exercisePlan.map((exercise) => (
                  <li key={exercise.id}>
                    {exercise.name}: {exercise.targetPerDay} {exercise.targetPerDay === 1 ? "time" : "times"} a day
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
