import { WarningIcon } from "./warning-icon";

// SPEC §7: shown on /login and /patient. The icon is decorative (U1.4): the
// words carry the message, and they are unchanged.
export function EmergencyBanner() {
  return (
    <p className="flex items-start gap-2 rounded border-2 border-warning-border bg-warning-surface px-4 py-3 font-medium">
      <span className="mt-0.5 text-warning">
        <WarningIcon decorative />
      </span>
      <span>Demo with synthetic data. Not for clinical use. In an emergency call 999.</span>
    </p>
  );
}
