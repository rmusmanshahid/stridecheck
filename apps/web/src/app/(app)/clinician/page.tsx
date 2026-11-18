import type { Metadata } from "next";
import { PatientsTable } from "./patients-table";

// The signed-in layout shows a loading state until /auth/me answers, so this
// navigation is not instant by design (see S1.5).
export const instant = false;

export const metadata: Metadata = { title: "Your patients · StrideCheck" };

export default function Page() {
  return <PatientsTable />;
}
