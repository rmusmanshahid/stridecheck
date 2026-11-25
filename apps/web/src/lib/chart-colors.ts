import type { ScaleKey } from "./score-summary";

// The chart colours (U1.1), in one place for the patient's chart and the
// clinician's charts. Recharts takes colours as props, so they are values here
// rather than Tailwind tokens. Their contrast on white is recorded in
// docs/accessibility.md. Colour is never the only signal: every chart draws
// one scale, named by the chart's heading, and has a text summary (U3.1).

export const SCALE_COLOR: Record<ScaleKey, string> = {
  pain: "#1d4ed8", // blue-700 (Tailwind 3)
  fatigue: "#b45309", // amber-700 (Tailwind 3)
  mobility: "#047857", // emerald-700 (Tailwind 3)
};

// The diamond on a day with an open alert, on the clinician's record only
// (U3.2): the `danger` token's colour. Its shape and size, not its colour, set
// it apart from the round dots.
export const ALERT_MARKER_COLOR = "#9f0712"; // red-800, the `danger` token

export const GRID_COLOR = "#cbd5e1"; // slate-300 (Tailwind 3)
export const AXIS_TEXT_COLOR = "#334155"; // slate-700 (Tailwind 3)
