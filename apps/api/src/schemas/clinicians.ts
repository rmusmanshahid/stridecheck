import { z } from "zod";

// Response: GET /clinicians/me/patients, one row per assigned patient.
export const patientListRow = z
  .strictObject({
    id: z.uuid(),
    patientRef: z.string(),
    name: z.string(),
    pathway: z.string(),
    lastCheckInAt: z.iso.datetime().nullable(),
    latestTotal: z.int().nullable(),
    trend: z.enum(["up", "down", "flat"]).nullable(),
    openAlerts: z.int(),
    daysSinceCheckIn: z.int().nullable(),
  })
  .meta({ id: "PatientListRow" });
