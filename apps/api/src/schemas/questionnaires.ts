import { z } from "zod";

// Request (moved unchanged from controllers/questionnaires.ts in S4.1).
export const questionnaireParams = z.strictObject({ code: z.string().min(1).max(100) });

// Stored JSON (moved unchanged from services/check-in.ts in S5.2). Rows are
// read through a schema, so a malformed row stops the request with a 500
// instead of being trusted.
export const storedItems = z.array(
  z.discriminatedUnion("type", [
    z.object({ linkId: z.string(), text: z.string(), type: z.literal("integer"), min: z.int(), max: z.int() }),
    z.object({ linkId: z.string(), text: z.string(), type: z.literal("choice-multiple") }),
  ]),
);

export function readStored<T extends z.ZodType>(schema: T, value: unknown, what: string): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Stored ${what} is not valid`);
  }
  return result.data;
}

const questionnaireItem = z
  .discriminatedUnion("type", [
    z.strictObject({ linkId: z.string(), text: z.string(), type: z.literal("integer"), min: z.int(), max: z.int() }),
    z.strictObject({ linkId: z.string(), text: z.string(), type: z.literal("choice-multiple") }),
  ])
  .meta({ id: "QuestionnaireItem" });

// Response: GET /questionnaires/:code.
export const questionnaireBody = z
  .strictObject({
    code: z.string(),
    version: z.int(),
    title: z.string(),
    items: z.array(questionnaireItem),
  })
  .meta({ id: "Questionnaire" });
