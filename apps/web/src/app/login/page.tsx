import type { Metadata } from "next";
import { EmergencyBanner } from "@/components/emergency-banner";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · StrideCheck" };

// /login: the banner, one line on what StrideCheck is, the form, and the demo
// accounts box. The box is rendered by LoginForm, because its "Use" buttons
// fill in the form's fields.
export default function LoginPage() {
  return (
    <main id="main" className="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
      <EmergencyBanner />
      <div>
        <h1 className="text-2xl font-bold">Sign in to StrideCheck</h1>
        <p className="mt-2 text-slate-700">
          A demo of a rehabilitation check-in pathway: patients send a short daily check-in, and clinicians see their
          patients sorted by concern, with alerts.
        </p>
      </div>
      <LoginForm />
    </main>
  );
}
