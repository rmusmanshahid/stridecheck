"use client";

import { ScaleChart } from "@/components/scale-chart";
import type { CheckIn } from "@/lib/patient-api";
import { SCALES } from "@/lib/score-summary";

// The last 14 days of the patient's scores (SPEC §7) as three small charts,
// one per scale, in the order of SCALES (U3.1). One line per chart, so lines
// never cross or hide one another, and each chart's heading names its scale,
// so there is no legend to keep in order. Under each chart is its text
// summary ("Pain: 4, down from 6 last week."): numbers only, because patients
// get no interpretation of their scores. The same component draws the three
// 30-day charts on the clinician's patient record.

const DAYS = 14;

type Props = {
  responses: CheckIn[]; // may reach further back than the charts, for the week comparison
  today: string; // "YYYY-MM-DD", the London date
};

export function ScoresChart({ responses, today }: Props) {
  return (
    <section aria-labelledby="scores-title" className="card flex flex-col gap-6">
      <h2 id="scores-title" className="text-xl font-bold">
        Your scores over the last {DAYS} days
      </h2>
      {SCALES.map(({ key, name }) => (
        <ScaleChart
          key={key}
          title={name}
          headingId={`scores-${key}`}
          scale={key}
          responses={responses}
          today={today}
          days={DAYS}
        />
      ))}
    </section>
  );
}
