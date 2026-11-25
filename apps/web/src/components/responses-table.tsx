"use client";

import { useEffect, useRef, useState } from "react";
import { WarningIcon } from "@/components/warning-icon";
import { longDate, mediumDate } from "@/lib/dates";

// A table of check-ins, newest first, used on the patient's history page and
// on the clinician's patient record. It scrolls inside its own container on
// narrow screens, and that container can be reached and scrolled with the
// keyboard. On the clinician's record each row also links to the check-in as
// FHIR JSON (SPEC §7); the patient's history has no such column.
//
// U4.2: the date is the shorter "Wed, 18 Nov 2026"; the FHIR link's name keeps
// the long date. The Total header says the total is out of 30 (pain, fatigue
// and mobility, 0 to 10 each). On the record only, a check-in that raised an
// open alert shows the icon and the word "Alert" under its date, in the row
// header, so screen readers hear it with every cell of the row. The patient's
// history never passes `alertResponseIds`: patients see no alerts (SPEC §7).
//
// U5.5: the table shows the newest 14 check-ins, two weeks of daily check-ins,
// with a button under it that shows the rest. Keyboard focus then moves to the
// date of the first row that was hidden, so reading carries on from there; that
// cell takes focus from the script only and adds no tab stop. Each visit starts
// with 14 again.

export type ResponseRow = {
  id: string;
  checkInDate: string; // "YYYY-MM-DD"
  totalScore: number;
  answers: { pain: number; fatigue: number; mobility: number; exercises: string[] };
};

type Props = {
  responses: ResponseRow[];
  caption: string;
  captionId: string;
  exerciseName: (id: string) => string;
  // The URL of a check-in as FHIR JSON; the column appears only when given.
  fhirHref?: (responseId: string) => string;
  // The check-ins with an open alert, marked "Alert"; on the record only.
  alertResponseIds?: ReadonlySet<string>;
};

const FIRST_ROWS = 14;

export function ResponsesTable({ responses, caption, captionId, exerciseName, fhirHref, alertResponseIds }: Props) {
  const [showAll, setShowAll] = useState(false);
  const firstShown = useRef<HTMLTableCellElement>(null);
  const rows = showAll ? responses : responses.slice(0, FIRST_ROWS);

  useEffect(() => {
    if (showAll) firstShown.current?.focus();
  }, [showAll]);

  return (
    <div className="flex flex-col items-start gap-3">
      <div role="region" aria-labelledby={captionId} tabIndex={0} className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption id={captionId} className="mb-2 text-left font-semibold">
            {caption}
          </caption>
          <thead>
            <tr className="border-b-2 border-line">
              <th scope="col" className="py-2 pr-4 pl-2">Date</th>
              <th scope="col" className="py-2 pr-4">Pain</th>
              <th scope="col" className="py-2 pr-4">Fatigue</th>
              <th scope="col" className="py-2 pr-4">Mobility</th>
              <th scope="col" className="py-2 pr-4">Total (out of 30)</th>
              <th scope="col" className="py-2 pr-4">Exercises completed</th>
              {fhirHref && <th scope="col" className="py-2 pr-4">FHIR</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((response, index) => (
              <tr key={response.id} className="border-b border-line align-top">
                <th
                  scope="row"
                  ref={index === FIRST_ROWS ? firstShown : undefined}
                  tabIndex={index === FIRST_ROWS ? -1 : undefined}
                  className="py-2 pr-4 pl-2 font-normal whitespace-nowrap"
                >
                  <div className="flex flex-col items-start gap-1">
                    <span>{mediumDate(response.checkInDate)}</span>
                    {alertResponseIds?.has(response.id) && (
                      <>
                        {/* The space keeps "Alert" a separate word in the row's
                            name; a flex container does not draw it. */}{" "}
                        <span className="inline-flex items-center gap-1 font-semibold text-danger">
                          <WarningIcon decorative />
                          Alert
                        </span>
                      </>
                    )}
                  </div>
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
                {fhirHref && (
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {/* A plain link: the target is the API (through the /api proxy), not a page.
                        It opens in a new tab, so the record stays open; the arrow shows that,
                        and the name says it. The name adds the date, so each link is distinct;
                        it starts with the visible text. (A visually hidden span would put a
                        stray space before the comma: browsers treat it as a separate block.) */}
                    <a
                      href={fhirHref(response.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`View as FHIR, check-in of ${longDate(response.checkInDate)}, opens in a new tab`}
                      className="font-medium text-primary underline"
                    >
                      View as FHIR <span aria-hidden="true">↗</span>
                    </a>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length < responses.length && (
        <button type="button" onClick={() => setShowAll(true)} className="button-secondary">
          Show all {responses.length} check-ins
        </button>
      )}
    </div>
  );
}
