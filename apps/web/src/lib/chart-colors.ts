import type { ScaleKey } from "./score-summary";

// The chart colours (U1.1), in one place for the patient's chart and the
// clinician's charts. Recharts takes colours as props, so they are values here
// rather than Tailwind tokens. Their contrast on white is recorded in
// docs/accessibility.md. Colour is never the only signal: the patient's chart
// gives each line its own dash pattern too, and every chart has a text summary.

export const SCALE_COLOR: Record<ScaleKey, string> = {
  pain: "#1d4ed8", // blue-700 (Tailwind 3)
  fatigue: "#b45309", // amber-700 (Tailwind 3)
  mobility: "#047857", // emerald-700 (Tailwind 3)
};

export const GRID_COLOR = "#cbd5e1"; // slate-300 (Tailwind 3)
export const AXIS_TEXT_COLOR = "#334155"; // slate-700 (Tailwind 3)
