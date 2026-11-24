import { Suspense, type ReactNode } from "react";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { SignedInShell } from "./signed-in-shell";

// With Cache Components, usePathname() in the shell suspends on pages whose
// id is only known at request time (/clinician/patients/[id]), and the build
// fails unless a Suspense boundary sits above it (found in CI in S3.3). The
// fallback is the shell's own loading state. On routes known at build time
// nothing suspends and the output is unchanged.
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main id="main" className="mx-auto max-w-3xl px-4 py-10">
          <LoadingPlaceholder label="Loading…" shape="page" />
        </main>
      }
    >
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}
