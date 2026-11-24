"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { apiFetch } from "@/lib/api";
import { homeFor, useMe, type Role } from "@/lib/session";

function roleFor(pathname: string): Role {
  return pathname.startsWith("/clinician") ? "CLINICIAN" : "PATIENT";
}

// The main navigation (U1.3): each role sees only its own pages. A link is
// marked as the current page only on an exact match, so on a patient record
// nothing is marked; that page has its own "Back to your patients" link.
const NAV_LINKS: Record<Role, { href: string; label: string }[]> = {
  PATIENT: [
    { href: "/patient", label: "Today" },
    { href: "/patient/history", label: "History" },
  ],
  CLINICIAN: [{ href: "/clinician", label: "Patients" }],
};

const ROLE_NAME: Record<Role, string> = { PATIENT: "patient", CLINICIAN: "clinician" };

// The signed-in shell. Shows a loading state, never page content, until
// /auth/me has answered and the user's role matches the section. Rendered
// by (app)/layout.tsx inside Suspense, because usePathname() suspends on
// routes whose id is only known at request time.
export function SignedInShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const me = useMe();
  const [logoutFailed, setLogoutFailed] = useState(false);

  const user = me.data;
  const target = me.isSuccess ? (user ? homeFor(user.role) : "/login") : null;
  const allowed = user !== undefined && user !== null && user.role === roleFor(pathname);

  useEffect(() => {
    if (target && !allowed) router.replace(target);
  }, [target, allowed, router]);

  async function logout() {
    setLogoutFailed(false);
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // The cookie may still be set; stay here so the user can try again.
      setLogoutFailed(true);
      return;
    }
    queryClient.clear();
    router.replace("/login");
  }

  if (me.isError) {
    return (
      <main id="main" className="mx-auto max-w-3xl px-4 py-10">
        <p role="alert">Could not reach the server.</p>
        <button
          type="button"
          onClick={() => me.refetch()}
          className="mt-4 button-secondary"
        >
          Try again
        </button>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main id="main" className="mx-auto max-w-3xl px-4 py-10">
        <LoadingPlaceholder label="Loading…" shape="page" />
      </main>
    );
  }

  // Clinician pages hold wide tables and three charts, so they get a wider
  // column; patient pages stay narrow. The header lines up with the page.
  const width = user.role === "CLINICIAN" ? "max-w-6xl" : "max-w-3xl";

  return (
    <>
      <header className="border-b border-line bg-surface">
        {/* One row from 640 px. On phones two rows: the wordmark, the links and
            Log out, then "Signed in as …" on its own line (order-last). Only
            that text moves, and it is not focusable, so the Tab order still
            follows the reading order. */}
        <div className={`mx-auto flex ${width} flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3`}>
          <Link href={homeFor(user.role)} className="font-bold">
            StrideCheck
          </Link>
          <nav aria-label="Main">
            <ul className="flex items-center gap-4">
              {NAV_LINKS[user.role].map((link) => {
                const current = pathname === link.href;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={current ? "page" : undefined}
                      className={
                        current
                          ? "inline-flex min-h-10 items-center font-semibold text-primary underline decoration-2 underline-offset-8"
                          : "inline-flex min-h-10 items-center hover:underline hover:underline-offset-8"
                      }
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <p className="order-last basis-full text-sm text-muted sm:order-none sm:ml-auto sm:basis-auto">
            Signed in as {user.displayName} ({ROLE_NAME[user.role]})
          </p>
          <button type="button" onClick={logout} className="button-secondary-sm ml-auto sm:ml-0">
            Log out
          </button>
        </div>
        {logoutFailed && (
          <p role="alert" className={`mx-auto ${width} px-4 pb-3 text-danger`}>
            Could not log out. Try again.
          </p>
        )}
      </header>
      <main id="main" className={`mx-auto ${width} px-4 py-10`}>
        {children}
      </main>
    </>
  );
}
