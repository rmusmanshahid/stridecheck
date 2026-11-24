"use client";

import type { QuestionnaireItem } from "@stridecheck/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, NetworkError } from "@/lib/api";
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
            <p id={hintId} className="mt-1 text-muted">
              {item.min} means {labels?.min ?? "lowest"}, {item.max} means {labels?.max ?? "highest"}.
            </p>
            {isMissing && (
              <p id={errorId} className="mt-1 font-medium text-danger">
                <span className="sr-only">Error: </span>
                {CHECK_IN_MESSAGES.missing(item)}
              </p>
            )}
            {/* gap-1.5 so all eleven fit on one row inside the card at the patient page's width (U1.2) */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {range(item.min, item.max).map((value) => (
                <label
                  key={value}
                  className="flex min-h-11 min-w-14 cursor-pointer items-center justify-center gap-2 rounded border border-border px-2 has-checked:bg-ink has-checked:text-white"
                >
                  <input
                    type="radio"
                    id={`${item.linkId}-${value}`}
                    name={item.linkId}
                    value={value}
                    checked={values[item.linkId] === value}
                    onChange={() => choose(item.linkId, value)}
                    className="h-5 w-5"
                  />
                  {value}
                </label>
              ))}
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
              {plan.map((exercise) => (
                <label key={exercise.id} className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    name="exercises"
                    value={exercise.id}
                    checked={exercises.includes(exercise.id)}
                    onChange={(event) => toggleExercise(exercise.id, event.target.checked)}
                    className="h-5 w-5"
                  />
                  {exercise.name}
                </label>
              ))}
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
