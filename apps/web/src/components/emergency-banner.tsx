// SPEC §7: shown on /login and /patient.
export function EmergencyBanner() {
  return (
    <p className="rounded border-2 border-warning-border bg-warning-surface px-4 py-3 font-medium">
      Demo with synthetic data. Not for clinical use. In an emergency call 999.
    </p>
  );
}
