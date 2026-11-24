"use client";

import type { QuestionnaireItem } from "@stridecheck/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, NetworkError } from "@/lib/api";
import { dailyTarget } from "@/lib/exercise-target";
import { type CheckInAnswers, type PlanItem, useSubmitCheckIn } from "@/lib/patient-api";

// Today's check-in (SPEC §7). Each scale is a radio group 0 to 10 in a
// fieldset with visible numbers and end labels; exercises are checkboxes from
// the patient's plan. Submit stays enabled: a missing scale is reported in an
// error summary that takes focus and links to each group, and inline on the
// group itself. Only answers are sent, never a total. Nothing is kept in the
// browser beyond this component's state.

type IntegerItem = Extract<QuestionnaireItem, { type: "integer" }>;

// End labels live here, not in the questionnaire definition (decided in S2.5).
// Pain and mobility follow SPEC §3; fatigue's were chosen in S2.5.
const END_LABELS: Record<string, { min: string; max: string }> = {
  pain: { min: "none", max: "worst imaginable" },
  fatigue: { min: "not tired", max: "exhausted" },
  mobility: { min: "no difficulty", max: "could not move" },
};

const SCALE_NAMES: Record<string, string> = { pain: "pain", fatigue: "fatigue", mobility: "mobility" };

export const CHECK_IN_MESSAGES = {
  summaryTitle: "There is a problem",
  missing: (item: IntegerItem) =>
    `Choose a ${SCALE_NAMES[item.linkId] ?? item.linkId} score from ${item.min} to ${item.max}`,
  alreadySubmitted: "You have already checked in today.",
  rejected: "Your answers could not be saved. Check them and try again.",
  network: "Could not reach the server. Check your connection and try again.",
  other: "Something went wrong. Try again.",
} as const;

function failureMessage(error: unknown): string | null {
  if (error instanceof NetworkError) return CHECK_IN_MESSAGES.network;
  if (error instanceof ApiError) {
    if (error.status === 401) return null; // the session is gone: Providers sends the user to /login
    if (error.status === 409) return CHECK_IN_MESSAGES.alreadySubmitted;
    if (error.status === 400) return CHECK_IN_MESSAGES.rejected;
  }
  return CHECK_IN_MESSAGES.other;
}

const range = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);
const firstOptionId = (item: IntegerItem) => `${item.linkId}-${item.min}`;

type Props = {
  items: QuestionnaireItem[];
  plan: PlanItem[];
  onSaved: () => void;
};

export function CheckInForm({ items, plan, onSaved }: Props) {
  const scales = items.filter((item): item is IntegerItem => item.type === "integer");
  const exercisesItem = items.find((item) => item.type === "choice-multiple");

  const [values, setValues] = useState<Record<string, number>>({});
  const [exercises, setExercises] = useState<string[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  // Bumped on every submit that finds missing scales, so focus moves to the
  // summary each time, not only the first.
  const [summaryFocusRequest, setSummaryFocusRequest] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const submit = useSubmitCheckIn();

  useEffect(() => {
    if (summaryFocusRequest > 0) summaryRef.current?.focus();
  }, [summaryFocusRequest]);

  function choose(linkId: string, value: number) {
    setValues((current) => ({ ...current, [linkId]: value }));
    setMissing((current) => current.filter((id) => id !== linkId));
  }

  function toggleExercise(id: string, done: boolean) {
    setExercises((current) => (done ? [...current, id] : current.filter((existing) => existing !== id)));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(null);
    const unanswered = scales.filter((item) => values[item.linkId] === undefined).map((item) => item.linkId);
    setMissing(unanswered);
    if (unanswered.length > 0) {
      setSummaryFocusRequest((count) => count + 1);
      return;
    }
    const answers: CheckInAnswers = {
      pain: values["pain"]!,
      fatigue: values["fatigue"]!,
      mobility: values["mobility"]!,
      // In plan order, whatever order they were ticked in.
      exercises: plan.map((exercise) => exercise.id).filter((id) => exercises.includes(id)),
    };
    submit.mutate(answers, {
      onSuccess: onSaved,
      onError: (error) => setFailure(failureMessage(error)),
    });
  }

  const missingItems = scales.filter((item) => missing.includes(item.linkId));

  return (
    <form onSubmit={onSubmit} noValidate className="card flex flex-col gap-8">
      {missingItems.length > 0 && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          aria-labelledby="error-summary-title"
          className="rounded border-4 border-danger p-4"
        >
          <h2 id="error-summary-title" className="text-lg font-bold">
            {CHECK_IN_MESSAGES.summaryTitle}
          </h2>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            {missingItems.map((item) => (
              <li key={item.linkId}>
                <a
                  href={`#${firstOptionId(item)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    document.getElementById(firstOptionId(item))?.focus();
                  }}
                  className="font-medium text-danger underline"
                >
                  {CHECK_IN_MESSAGES.missing(item)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {scales.map((item) => {
        const labels = END_LABELS[item.linkId];
        const isMissing = missing.includes(item.linkId);
        const hintId = `${item.linkId}-hint`;
        const errorId = `${item.linkId}-error`;
        return (
          <fieldset
            key={item.linkId}
            aria-describedby={isMissing ? `${hintId} ${errorId}` : hintId}
            className={isMissing ? "border-l-4 border-danger pl-4" : ""}
          >
            <legend className="text-lg font-semibold">{item.text}</legend>
            {/* The group's description for screen readers. Sighted users see
                the same words as the end labels under 0 and 10 (U2.1). */}
            <p id={hintId} className="sr-only">
              {item.min} means {labels?.min ?? "lowest"}, {item.max} means {labels?.max ?? "highest"}.
            </p>
            {isMissing && (
              <p id={errorId} className="mt-1 font-medium text-danger">
                <span className="sr-only">Error: </span>
                {CHECK_IN_MESSAGES.missing(item)}
              </p>
            )}
            {/* Score tiles (U2.1): 6 columns on phones (0 to 5, then 6 to 10),
                11 from 640 px. Each tile is the radio's label; the radio is
                transparent and covers the whole tile, so it stays the real
                input (arrow keys, name, clicks and taps land on it) while the
                tile shows its focus and selected state. Selected is a fill and
                a tick, not colour alone. No colour scale: patients get no
                interpretation of their scores (SPEC §7). */}
            <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-11">
              {range(item.min, item.max).map((value) => {
                const endLabel =
                  value === item.min ? labels?.min : value === item.max ? labels?.max : undefined;
                return (
                  <div key={value} className="flex flex-col gap-1">
                    <label className="group relative flex min-h-11 cursor-pointer items-center justify-center rounded border border-border bg-surface font-medium hover:bg-secondary-hover has-checked:border-primary has-checked:bg-primary has-checked:text-white has-checked:hover:bg-primary-hover has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus">
                      <input
                        type="radio"
                        id={`${item.linkId}-${value}`}
                        name={item.linkId}
                        value={value}
                        checked={values[item.linkId] === value}
                        onChange={() => choose(item.linkId, value)}
                        className="absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none opacity-0"
                      />
                      {value}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="absolute top-0.5 right-0.5 hidden h-3.5 w-3.5 group-has-checked:block"
                      >
                        <path
                          d="M3 8.5 6.5 12 13 4.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </label>
                    {/* Outside the label, so the radio's name stays the bare
                        number. Only 0 and 10 have one and the cells beside
                        them are empty below, so the words may run under the
                        neighbouring tiles instead of wrapping. Hidden from
                        screen readers, which hear the hint instead. */}
                    {endLabel && (
                      <span
                        aria-hidden="true"
                        className={`text-sm whitespace-nowrap text-muted ${value === item.min ? "self-start" : "self-end"}`}
                      >
                        {endLabel}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      {exercisesItem && (
        <fieldset>
          <legend className="text-lg font-semibold">{exercisesItem.text}</legend>
          {plan.length === 0 ? (
            <p className="mt-1">There are no exercises in your plan.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {/* Each exercise's daily target sits outside its label, so the
                  checkbox's name stays the exercise name; the checkbox points
                  to it as its description (U2.2). */}
              {plan.map((exercise) => {
                const targetId = `exercise-${exercise.id}-target`;
                return (
                  <div key={exercise.id} className="flex flex-wrap items-center gap-x-3">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        name="exercises"
                        value={exercise.id}
                        checked={exercises.includes(exercise.id)}
                        onChange={(event) => toggleExercise(exercise.id, event.target.checked)}
                        aria-describedby={targetId}
                        className="h-5 w-5"
                      />
                      {exercise.name}
                    </label>
                    <span id={targetId} className="text-sm text-muted">
                      {dailyTarget(exercise.targetPerDay)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </fieldset>
      )}

      {failure && (
        <p role="alert" className="font-medium text-danger">
          {failure}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={submit.isPending}
          className="button-primary"
        >
          {submit.isPending ? "Saving…" : "Submit check-in"}
        </button>
      </div>
    </form>
  );
}
