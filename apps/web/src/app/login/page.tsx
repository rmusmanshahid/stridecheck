import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · StrideCheck" };

// Synthetic accounts created by `pnpm seed`.
const DEMO_ACCOUNTS = [
  { role: "Clinician", email: "dr.khan@example.test" },
  { role: "Patient", email: "patient.one@example.test" },
];
const DEMO_PASSWORD = "stridecheck-demo";

export default function LoginPage() {
  return (
    <main id="main" className="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
      <p className="rounded border-2 border-amber-700 bg-amber-50 px-4 py-3 font-medium">
        Demo with synthetic data. Not for clinical use. In an emergency call 999.
      </p>
      <h1 className="text-2xl font-bold">Sign in to StrideCheck</h1>
      <LoginForm />
      <section aria-labelledby="demo-accounts" className="rounded border border-slate-400 px-4 py-3">
        <h2 id="demo-accounts" className="font-semibold">
          Demo accounts
        </h2>
        <ul className="mt-2 flex flex-col gap-1">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              {account.role}: <span className="font-mono">{account.email}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2">
          Password for both: <span className="font-mono">{DEMO_PASSWORD}</span>
        </p>
      </section>
    </main>
  );
}
