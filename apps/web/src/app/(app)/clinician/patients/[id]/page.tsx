import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { PatientRecord } from "./patient-record";

// The signed-in layout shows a loading state until /auth/me answers, so this
// navigation is not instant by design (see S1.5).
export const instant = false;

export const metadata: Metadata = { title: "Patient record · StrideCheck" };

// The record reads its id with useParams(). With Cache Components, an id that
// is only known at request time makes useParams() suspend; this boundary
// catches that with a record-specific loading message. (The build failure on
// this route found in CI in S3.3 came from usePathname() in the signed-in
// shell, and is fixed by the boundary in (app)/layout.tsx.)
export default function Page() {
  return (
    <Suspense fallback={<LoadingPlaceholder label="Loading the patient record…" shape="page" />}>
      <PatientRecord />
    </Suspense>
  );
}
