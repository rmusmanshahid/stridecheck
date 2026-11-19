import type { FhirQuestionnaire, FhirQuestionnaireResponse } from "@stridecheck/shared";
import { z } from "zod";

// Request: GET /fhir/QuestionnaireResponse/:responseId. (GET
// /fhir/Questionnaire/:code reuses questionnaireParams.)
export const fhirResponseParams = z.strictObject({ responseId: z.uuid() });

// Stored JSON: a response's answers, keyed by linkId. The FHIR mapping checks
// each answer against its questionnaire item.
export const storedAnswers = z.record(z.string(), z.union([z.number(), z.array(z.string())]));

// Responses, for the OpenAPI document. They are produced by the mapping in
// packages/shared; `satisfies` keeps these in step with its types.
export const fhirQuestionnaire = z
  .strictObject({
    resourceType: z.literal("Questionnaire"),
    url: z.url(),
    version: z.string(),
    name: z.string(),
    title: z.string(),
    status: z.literal("active"),
    item: z.array(
      z.strictObject({
        linkId: z.string(),
        text: z.string(),
        type: z.enum(["integer", "string"]),
        repeats: z.literal(true).optional(),
      }),
    ),
  })
  .meta({ id: "FhirQuestionnaire" }) satisfies z.ZodType<FhirQuestionnaire>;

export const fhirQuestionnaireResponse = z
  .strictObject({
    resourceType: z.literal("QuestionnaireResponse"),
    status: z.literal("completed"),
    questionnaire: z.string().meta({ description: "The questionnaire's canonical url, then `|` and its version" }),
    subject: z.strictObject({ reference: z.string().meta({ description: "Patient/<patientProfileId>" }) }),
    authored: z.iso.datetime(),
    item: z.array(
      z.strictObject({
        linkId: z.string(),
        answer: z
          .array(z.union([z.strictObject({ valueInteger: z.int() }), z.strictObject({ valueString: z.string() })]))
          .min(1),
      }),
    ),
  })
  .meta({ id: "FhirQuestionnaireResponse" }) satisfies z.ZodType<FhirQuestionnaireResponse>;
