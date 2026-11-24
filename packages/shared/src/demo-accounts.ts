// The demo accounts. The seed (apps/api/prisma/seed.ts) creates them and the
// login page lists them, both from this one list, so the page always shows the
// accounts that exist. Synthetic people only. The password is public on
// purpose: the live demo prints it on its login page.

export const DEMO_PASSWORD = "stridecheck-demo";

export type DemoPatient = { patientRef: string; displayName: string; email: string };
export type DemoClinician = { displayName: string; email: string; patients: readonly DemoPatient[] };

// "SC-0006", "Test Patient Six", "patient.six@example.test"
function patient(number: number, word: string): DemoPatient {
  return {
    patientRef: `SC-${String(number).padStart(4, "0")}`,
    displayName: `Test Patient ${word}`,
    email: `patient.${word.toLowerCase()}@example.test`,
  };
}

/**
 * Three clinicians with five patients each. The seed gives every clinician's
 * five patients the same five scenarios, in this order: today left free, quiet,
 * a severe score today, improving, worsening today. So each clinician account
 * is a complete demo on its own. Dr Test Khan's patients, SC-0001 to SC-0005,
 * are the ones the browser tests use.
 */
export const DEMO_CLINICIANS: readonly DemoClinician[] = [
  {
    displayName: "Dr Test Khan",
    email: "dr.khan@example.test",
    patients: [patient(1, "One"), patient(2, "Two"), patient(3, "Three"), patient(4, "Four"), patient(5, "Five")],
  },
  {
    displayName: "Dr Test Patel",
    email: "dr.patel@example.test",
    patients: [patient(6, "Six"), patient(7, "Seven"), patient(8, "Eight"), patient(9, "Nine"), patient(10, "Ten")],
  },
  {
    displayName: "Dr Test Jones",
    email: "dr.jones@example.test",
    patients: [
      patient(11, "Eleven"),
      patient(12, "Twelve"),
      patient(13, "Thirteen"),
      patient(14, "Fourteen"),
      patient(15, "Fifteen"),
    ],
  },
];
