import type { Metadata } from "next";
import { PatientRecord } from "./patient-record";

// The signed-in layout shows a loading state until /auth/me answers, so this
// navigation is not instant by design (see S1.5). The record reads its id in
// the browser, so this server file does not read params.
export const instant = false;

export const metadata: Metadata = { title: "Patient record · StrideCheck" };

export default function Page() {
  return <PatientRecord />;
}
