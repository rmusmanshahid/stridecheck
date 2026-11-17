"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { ME_KEY } from "@/lib/session";

// The session is gone (expired, or logged out elsewhere) when an API call
// answers 401 UNAUTHENTICATED. /auth/me answers 401 by design and is turned
// into "not signed in" before it reaches the cache, and a failed login is 401
// INVALID_CREDENTIALS, so neither of them triggers this.
function isSessionGone(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401 && error.code === "UNAUTHENTICATED";
}

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();

  // One client per browser session, created on first render. Data lives in
  // memory only: nothing is written to localStorage or sessionStorage.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // An answer from the API (4xx or 5xx) will not change on retry, and
          // retrying a 401 would only delay the redirect. Retry only when the
          // server could not be reached.
          queries: { retry: (failureCount, error) => !(error instanceof ApiError) && failureCount < 2 },
        },
      }),
  );

  // Any query or mutation that fails because the session is gone clears the
  // cached data and sends the user to /login. The order matters: clearing
  // everything at once makes the queries of the page still on screen fetch
  // again, get another 401 and clear again, in a loop that also starves the
  // navigation (found in the S2.5 browser check). So the user is marked as
  // signed out first, which makes the signed-in layout stop rendering the
  // page; the rest of the cache is removed once that page has gone.
  useEffect(() => {
    let handling = false;
    const onError = (error: unknown) => {
      if (!isSessionGone(error) || handling) return;
      handling = true;
      queryClient.setQueryData(ME_KEY, null);
      router.replace("/login");
      setTimeout(() => {
        queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
        handling = false;
      }, 0);
    };
    const stopQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") onError(event.action.error);
    });
    const stopMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") onError(event.action.error);
    });
    return () => {
      stopQueries();
      stopMutations();
    };
  }, [queryClient, router]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
