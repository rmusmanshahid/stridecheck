import { describe, expect, it } from "vitest";
import { DEMO_CLINICIANS } from "./demo-accounts.ts";

// Test U0.1: the demo accounts are obviously synthetic and unique, because the
// seed creates exactly these and the live login page prints them.

const clinicianEmails = DEMO_CLINICIANS.map((clinician) => clinician.email);
const patients = DEMO_CLINICIANS.flatMap((clinician) => clinician.patients);

describe("DEMO_CLINICIANS", () => {
  it("has three clinicians with five patients each, numbered SC-0001 to SC-0015 in order", () => {
    expect(DEMO_CLINICIANS.map((clinician) => clinician.patients.length)).toEqual([5, 5, 5]);
    expect(patients.map((patient) => patient.patientRef)).toEqual(
      Array.from({ length: 15 }, (_, index) => `SC-${String(index + 1).padStart(4, "0")}`),
    );
  });

  it("uses only example.test emails and test names, each email once", () => {
    const emails = [...clinicianEmails, ...patients.map((patient) => patient.email)];
    expect(new Set(emails).size).toBe(emails.length);
    for (const email of emails) expect(email).toMatch(/^[a-z.]+@example\.test$/);
    for (const clinician of DEMO_CLINICIANS) expect(clinician.displayName).toMatch(/^Dr Test /);
    for (const patient of patients) expect(patient.displayName).toMatch(/^Test Patient /);
  });
});
