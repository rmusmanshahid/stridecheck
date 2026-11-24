import { DEMO_CLINICIANS, DEMO_PASSWORD } from "@stridecheck/shared";

// The "demo accounts" box on /login (SPEC §7): every account the seed creates,
// from the shared list, grouped by clinician. A "Use" button fills in the
// sign-in form; it does not sign in. Its accessible name starts with the
// visible word and adds the email, so each button is distinct.

type Props = { onUse: (email: string) => void };

function AccountRow({ label, email, onUse }: { label: string; email: string; onUse: (email: string) => void }) {
  return (
    <li className="flex items-center justify-between gap-3 py-1">
      <span className="min-w-0">
        <span className="block text-sm text-slate-700">{label}</span>
        <span className="block font-mono text-sm break-words">{email}</span>
      </span>
      <button
        type="button"
        aria-label={`Use ${email}`}
        onClick={() => onUse(email)}
        className="min-h-10 shrink-0 rounded border border-slate-500 px-3 text-sm font-medium"
      >
        Use
      </button>
    </li>
  );
}

export function DemoAccounts({ onUse }: Props) {
  return (
    <section aria-labelledby="demo-accounts" className="rounded border border-slate-400 px-4 py-3">
      <h2 id="demo-accounts" className="font-semibold">
        Demo accounts
      </h2>
      <p className="mt-2">
        Password for every account: <span className="font-mono">{DEMO_PASSWORD}</span>
      </p>
      <p className="mt-2">
        Each clinician has five patients of their own. To see an alert arrive, sign in as a patient, submit a
        check-in with a pain score of 10, then sign in as their clinician.
      </p>
      {DEMO_CLINICIANS.map((clinician, index) => (
        <section key={clinician.email} aria-labelledby={`demo-clinician-${index}`} className="mt-4">
          <h3 id={`demo-clinician-${index}`} className="font-semibold">
            {clinician.displayName}
          </h3>
          <ul className="mt-1 flex flex-col">
            <AccountRow label="Clinician" email={clinician.email} onUse={onUse} />
            {clinician.patients.map((patient) => (
              <AccountRow
                key={patient.email}
                label={`Patient ${patient.patientRef}`}
                email={patient.email}
                onUse={onUse}
              />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
