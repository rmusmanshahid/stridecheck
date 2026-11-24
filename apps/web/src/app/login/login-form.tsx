"use client";

import { DEMO_PASSWORD } from "@stridecheck/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, apiFetch, NetworkError } from "@/lib/api";
import { homeFor, ME_KEY, useMe, type Me } from "@/lib/session";
import { DemoAccounts } from "./demo-accounts";

export const LOGIN_MESSAGES = {
  credentials: "Invalid email or password.",
  rateLimited: "Too many failed attempts. Try again later.",
  network: "Could not reach the server. Check your connection and try again.",
  other: "Something went wrong. Try again.",
} as const;

function messageFor(error: unknown): string {
  if (error instanceof NetworkError) return LOGIN_MESSAGES.network;
  if (error instanceof ApiError) {
    if (error.status === 401) return LOGIN_MESSAGES.credentials;
    if (error.status === 429) return LOGIN_MESSAGES.rateLimited;
  }
  return LOGIN_MESSAGES.other;
}

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  // A demo account's "Use" button: fill in the form and move focus to Sign in,
  // so Enter signs in. It does not sign in by itself.
  function fillDemoAccount(demoEmail: string) {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
    submitRef.current?.focus();
  }

  // Already signed in: go to your own page instead of the form.
  const signedInAs = me.data?.role;
  useEffect(() => {
    if (signedInAs) router.replace(homeFor(signedInAs));
  }, [signedInAs, router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await apiFetch<Me>("/api/v1/auth/login", {
        method: "POST",
        body: { email, password },
      });
      // The login response has the same shape as /auth/me: cache it so the
      // signed-in pages render without another request.
      queryClient.setQueryData(ME_KEY, user);
      // Cache Components keeps this page mounted but hidden after navigation;
      // do not leave the password in its state.
      setPassword("");
      router.replace(homeFor(user.role));
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} className="card flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="email" className="font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="rounded border border-border px-3 py-2"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="rounded border border-border px-3 py-2"
          />
        </div>
        {/* Always in the page, so errors are announced. While empty it is
            visually hidden (sr-only takes it out of the flow, so it adds no
            gap above Sign in) but stays in the accessibility tree (U1.4). */}
        <p role="alert" className="text-danger empty:sr-only">
          {error}
        </p>
        <button
          ref={submitRef}
          type="submit"
          disabled={submitting}
          className="button-primary"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <DemoAccounts onUse={fillDemoAccount} />
    </>
  );
}
