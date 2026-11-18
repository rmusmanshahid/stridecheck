import { longDate } from "@/lib/dates";

// A table of check-ins, newest first, used on the patient's history page and
// on the clinician's patient record. It scrolls inside its own container on
// narrow screens, and that container can be reached and scrolled with the
// keyboard.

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
};

export function ResponsesTable({ responses, caption, captionId, exerciseName }: Props) {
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
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
