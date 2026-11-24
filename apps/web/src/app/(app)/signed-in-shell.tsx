"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import { homeFor, useMe, type Role } from "@/lib/session";

function roleFor(pathname: string): Role {
  return pathname.startsWith("/clinician") ? "CLINICIAN" : "PATIENT";
}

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
        <p role="status">Loading…</p>
      </main>
    );
  }

  // Clinician pages hold wide tables and three charts, so they get a wider
  // column; patient pages stay narrow. The header lines up with the page.
  const width = user.role === "CLINICIAN" ? "max-w-6xl" : "max-w-3xl";

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className={`mx-auto flex ${width} flex-wrap items-center justify-between gap-4 px-4 py-3`}>
          <p className="font-bold">StrideCheck</p>
          <div className="flex items-center gap-4">
            <p>Signed in as {user.displayName}</p>
            <button
              type="button"
              onClick={logout}
              className="button-secondary-sm"
            >
              Log out
            </button>
          </div>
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
