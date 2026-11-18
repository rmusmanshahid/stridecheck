import { z } from "zod";
import { planItem } from "./common.ts";

// Requests (moved unchanged from controllers/patients.ts in S4.1).

// Optional London dates ("YYYY-MM-DD"), both inclusive, on checkInDate.
export const responsesQuery = z
  .strictObject({ from: z.iso.date().optional(), to: z.iso.date().optional() })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "from must not be after to",
    path: ["from"],
  });

export const patientParams = z.strictObject({ id: z.uuid() });
export const alertsQuery = z.strictObject({ status: z.enum(["OPEN", "ACKNOWLEDGED"]).optional() });

// For the OpenAPI document only. The real check-in body is validated by a
// schema built per request from the active questionnaire and the patient's
// own exercise plan (services/check-in.ts); this is its v1 shape.
export const checkInBodyV1 = z
  .strictObject({
    pain: z.int().min(0).max(10),
    fatigue: z.int().min(0).max(10),
    mobility: z.int().min(0).max(10),
    exercises: z.array(z.string()).describe("Ids from the patient's exercise plan, each at most once"),
  })
  .meta({ id: "CheckInBody" });

// Responses.

export const ownProfile = z
  .strictObject({
    patientRef: z.string(),
    displayName: z.string(),
    pathway: z.string(),
    startedAt: z.iso.datetime(),
    exercisePlan: z.array(planItem),
  })
  .meta({ id: "OwnProfile" });

export const checkInRow = z
  .strictObject({
    id: z.uuid(),
    submittedAt: z.iso.datetime(),
    checkInDate: z.iso.date(),
    totalScore: z.int(),
    answers: z.strictObject({
      pain: z.int(),
      fatigue: z.int(),
      mobility: z.int(),
      exercises: z.array(z.string()),
    }),
  })
  .meta({ id: "CheckIn" });

export const patientRecord = z
  .strictObject({
    id: z.uuid(),
    patientRef: z.string(),
    name: z.string(),
    pathway: z.string(),
    startedAt: z.iso.datetime(),
    exercisePlan: z.array(planItem),
  })
  .meta({ id: "PatientRecord" });
