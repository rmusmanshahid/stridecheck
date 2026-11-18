import { z } from "zod";

// Request (moved unchanged from controllers/questionnaires.ts in S4.1).
export const questionnaireParams = z.strictObject({ code: z.string().min(1).max(100) });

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
