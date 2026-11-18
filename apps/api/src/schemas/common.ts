import { z } from "zod";

// Shapes shared across areas. Response schemas describe what the API sends;
// they feed the OpenAPI document (lib/openapi.ts) and are checked against
// real responses in test/openapi.test.ts so they cannot drift.

// SPEC §4: every error response.
export const errorBody = z
  .strictObject({
    error: z.strictObject({
      code: z.string(),
      message: z.string(),
      details: z.array(z.strictObject({ field: z.string(), message: z.string() })),
    }),
  })
  .meta({ id: "Error" });

export const healthBody = z
  .strictObject({ status: z.enum(["ok", "error"]), db: z.enum(["ok", "down"]) })
  .meta({ id: "Health" });

export const planItem = z
  .strictObject({ id: z.string(), name: z.string(), targetPerDay: z.number() })
  .meta({ id: "ExercisePlanItem" });
