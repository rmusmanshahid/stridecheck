"use client";

import { CartesianGrid, type DotItemDotProps, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ALERT_MARKER_COLOR, AXIS_TEXT_COLOR, GRID_COLOR, SCALE_COLOR } from "@/lib/chart-colors";
import { addDays, longDate, shortDate } from "@/lib/dates";
import { type ScaleKey, summariseScale } from "@/lib/score-summary";

// One scale over the last N days: the patient's three 14-day charts and the
// three 30-day charts on the clinician's patient record (SPEC §7). The chart
// is hidden from screen readers; the visible summary under it says the same
// in words. Days without a check-in are gaps in the line. On the record only,
// `markedDates` (the days with an open alert, U3.2) get a diamond instead of
// the round dot; patients see no alerts, so their charts never pass it.

type Scored = { checkInDate: string; answers: Record<ScaleKey, number> };

type Props = {
  title: string; // the chart's heading, e.g. "Pain"
  headingId: string;
  scale: ScaleKey;
  responses: Scored[]; // may reach further back than the chart, for the week comparison
  today: string; // "YYYY-MM-DD", the London date
  days: number;
  markedDates?: ReadonlySet<string>;
};

const DOT_RADIUS = 3;
const DIAMOND_HALF = 6; // centre to corner, in px

// The round dot, or a larger diamond on a marked day. Recharts calls this for
// every point; a day without a check-in has no y and draws nothing.
function ChartDot({ cx, cy, stroke, payload }: DotItemDotProps) {
  if (typeof cx !== "number" || typeof cy !== "number") return null;
  if ((payload as { marked: boolean }).marked) {
    const s = DIAMOND_HALF;
    return (
      <path
        d={`M ${cx} ${cy - s} L ${cx + s} ${cy} L ${cx} ${cy + s} L ${cx - s} ${cy} Z`}
        fill={ALERT_MARKER_COLOR}
        stroke="#fff"
        strokeWidth={1.5}
      />
    );
  }
  return <circle cx={cx} cy={cy} r={DOT_RADIUS} fill="#fff" stroke={stroke} strokeWidth={2} />;
}

export function ScaleChart({ title, headingId, scale, responses, today, days, markedDates }: Props) {
  const byDate = new Map(responses.map((response) => [response.checkInDate, response]));
  const data = Array.from({ length: days }, (_, index) => {
    const date = addDays(today, index - (days - 1));
    return {
      label: shortDate(date),
      value: byDate.get(date)?.answers[scale] ?? null,
      marked: markedDates?.has(date) ?? false,
    };
  });
  const firstDay = addDays(today, -(days - 1));
  const summary = summariseScale(
    responses.filter((response) => response.checkInDate >= addDays(firstDay, -7)),
    scale,
  );
  const inChart = summary !== null && summary.latestDate >= firstDay;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-lg font-semibold">
        {title}
      </h3>
      <div aria-hidden="true" className="h-48 w-full">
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
            <Line
              type="linear"
              dataKey="value"
              name={title}
              stroke={SCALE_COLOR[scale]}
              strokeWidth={2}
              dot={ChartDot}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {inChart && summary ? (
        <p>
          Latest check-in {longDate(summary.latestDate)}. {summary.line}
        </p>
      ) : (
        <p>No check-ins in the last {days} days.</p>
      )}
    </section>
  );
}
