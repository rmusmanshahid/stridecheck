"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS_TEXT_COLOR, GRID_COLOR, SCALE_COLOR } from "@/lib/chart-colors";
import { addDays, longDate, shortDate } from "@/lib/dates";
import type { CheckIn } from "@/lib/patient-api";
import { SCALES, type ScaleKey, summariseScores } from "@/lib/score-summary";

// The last 14 days of the three scales (SPEC §7). Each line has its own dash
// pattern as well as its own colour, and the legend names them, so colour is
// never the only signal. The chart is hidden from screen readers: the text
// summary below it says the same thing in words. Days without a check-in are
// gaps in the lines.

const DAYS = 14;

const LINE_STYLE: Record<ScaleKey, { stroke: string; dash?: string }> = {
  pain: { stroke: SCALE_COLOR.pain },
  fatigue: { stroke: SCALE_COLOR.fatigue, dash: "6 4" },
  mobility: { stroke: SCALE_COLOR.mobility, dash: "2 3" },
};

type Props = {
  responses: CheckIn[]; // may reach further back than the chart, for the week comparison
  today: string; // "YYYY-MM-DD", the London date
};

export function ScoresChart({ responses, today }: Props) {
  const byDate = new Map(responses.map((response) => [response.checkInDate, response]));
  const data = Array.from({ length: DAYS }, (_, index) => {
    const date = addDays(today, index - (DAYS - 1));
    const answers = byDate.get(date)?.answers;
    return {
      label: shortDate(date),
      pain: answers?.pain ?? null,
      fatigue: answers?.fatigue ?? null,
      mobility: answers?.mobility ?? null,
    };
  });
  const summary = summariseScores(responses);

  return (
    <section aria-labelledby="scores-title" className="card flex flex-col gap-3">
      <h2 id="scores-title" className="text-xl font-bold">
        Your scores over the last 14 days
      </h2>
      <div aria-hidden="true" className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis dataKey="label" interval="preserveStartEnd" tick={{ fill: AXIS_TEXT_COLOR, fontSize: 12 }} />
            <YAxis
              domain={[0, 10]}
              ticks={[0, 2, 4, 6, 8, 10]}
              width={32}
              tick={{ fill: AXIS_TEXT_COLOR, fontSize: 12 }}
            />
            <Tooltip />
            <Legend />
            {SCALES.map(({ key, name }) => (
              <Line
                key={key}
                type="linear"
                dataKey={key}
                name={name}
                stroke={LINE_STYLE[key].stroke}
                strokeDasharray={LINE_STYLE[key].dash}
                strokeWidth={2}
                dot={{ r: 3 }}
                legendType="plainline"
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div>
        {summary.latestDate ? (
          <>
            <p>Your latest check-in was on {longDate(summary.latestDate)}.</p>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
              {summary.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>No check-ins in the last 14 days.</p>
        )}
      </div>
    </section>
  );
}
