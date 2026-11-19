import { longDate } from "@/lib/dates";

// A table of check-ins, newest first, used on the patient's history page and
// on the clinician's patient record. It scrolls inside its own container on
// narrow screens, and that container can be reached and scrolled with the
// keyboard. On the clinician's record each row also links to the check-in as
// FHIR JSON (SPEC §7); the patient's history has no such column.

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
};

export function ResponsesTable({ responses, caption, captionId, exerciseName, fhirHref }: Props) {
  return (
    <div role="region" aria-labelledby={captionId} tabIndex={0} className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption id={captionId} className="mb-2 text-left font-semibold">
          {caption}
        </caption>
        <thead>
          <tr className="border-b-2 border-slate-400">
            <th scope="col" className="py-2 pr-4">Date</th>
            <th scope="col" className="py-2 pr-4">Pain</th>
            <th scope="col" className="py-2 pr-4">Fatigue</th>
            <th scope="col" className="py-2 pr-4">Mobility</th>
            <th scope="col" className="py-2 pr-4">Total</th>
            <th scope="col" className="py-2 pr-4">Exercises completed</th>
            {fhirHref && <th scope="col" className="py-2 pr-4">FHIR</th>}
          </tr>
        </thead>
        <tbody>
          {responses.map((response) => (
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
                    className="font-medium text-blue-800 underline"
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
  );
}
