"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { homeFor, useMe } from "@/lib/session";

// Entry point: one /auth/me call, then off to the right place.
export default function Home() {
  const router = useRouter();
  const me = useMe();
  const target = me.isSuccess ? (me.data ? homeFor(me.data.role) : "/login") : null;

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      {me.isError ? (
        <>
          <p role="alert">Could not reach the server.</p>
          <button
            type="button"
            onClick={() => me.refetch()}
            className="mt-4 button-secondary"
          >
            Try again
          </button>
        </>
      ) : (
        <LoadingPlaceholder label="Loading…" shape="page" />
      )}
    </main>
  );
}
