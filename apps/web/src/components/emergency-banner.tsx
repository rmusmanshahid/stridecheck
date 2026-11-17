// SPEC §7: shown on /login and /patient.
export function EmergencyBanner() {
  return (
    <p className="rounded border-2 border-amber-700 bg-amber-50 px-4 py-3 font-medium">
      Demo with synthetic data. Not for clinical use. In an emergency call 999.
    </p>
  );
}
