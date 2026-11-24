import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found · StrideCheck" };

// Any address with no page (U1.4). It renders in the root layout, outside
// the signed-in shell, so it has its own <main> for the skip link. The link
// goes to "/", which sends a signed-in user to their own home and anyone
// else to /login.
export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      <div className="card flex flex-col items-start gap-3">
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p>There is no page at this address.</p>
        <Link href="/" className="font-medium text-primary underline">
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
