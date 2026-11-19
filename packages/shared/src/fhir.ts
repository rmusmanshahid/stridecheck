// FHIR R4 export of the check-in (SPEC §5). The database stores nothing in
// FHIR form: the FHIR endpoints (S5.2) and the HAPI round-trip script (S5.3)
// convert rows with these two functions when asked.
//
// Mapping decisions:
// - The Questionnaire's canonical `url` is `<baseUrl>/fhir/Questionnaire/<code>`.
//   `baseUrl` is passed in (no trailing slash); the caller decides it.
// - Scales are FHIR `integer` items, answered with `valueInteger`.
// - `exercises` (our "choice-multiple") is a repeating FHIR `string` item,
//   answered with one `valueString` per completed exercise id. FHIR `choice`
//   would need `valueCoding` answers instead.
// - FHIR does not allow an empty `answer` array, so a response with no
//   completed exercises has no `exercises` item.
// - The patient is referenced by `PatientProfile.id` only, never by name.

import type { Questionnaire, QuestionnaireItem, ResponseAnswers } from "./questionnaire.ts";

export type FhirQuestionnaireItem = {
  linkId: string;
  text: string;
  type: "integer" | "string";
  repeats?: true;
};

export type FhirQuestionnaire = {
  resourceType: "Questionnaire";
  url: string;
  version: string;
  name: string;
  title: string;
  status: "active";
  item: FhirQuestionnaireItem[];
};

export type FhirAnswer = { valueInteger: number } | { valueString: string };

export type FhirQuestionnaireResponseItem = { linkId: string; answer: FhirAnswer[] };

export type FhirQuestionnaireResponse = {
  resourceType: "QuestionnaireResponse";
  status: "completed";
  questionnaire: string;
  subject: { reference: string };
  authored: string;
  item: FhirQuestionnaireResponseItem[];
};

/** The parts of a `Response` row the export uses. */
export type ResponseForFhir = {
  patientProfileId: string;
  submittedAt: Date;
  answers: ResponseAnswers;
};

function canonicalUrl(baseUrl: string, code: string): string {
  return `${baseUrl}/fhir/Questionnaire/${code}`;
}

// FHIR expects a computer-friendly name: "daily-rehab-checkin" → "DailyRehabCheckin".
function nameFromCode(code: string): string {
  return code
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join("");
}

function toFhirItem(item: QuestionnaireItem): FhirQuestionnaireItem {
  const { linkId, text } = item;
  return item.type === "integer"
    ? { linkId, text, type: "integer" }
    : { linkId, text, type: "string", repeats: true };
}

/** A questionnaire row as a FHIR R4 `Questionnaire`. */
export function toFhirQuestionnaire(questionnaire: Questionnaire, baseUrl: string): FhirQuestionnaire {
  return {
    resourceType: "Questionnaire",
    url: canonicalUrl(baseUrl, questionnaire.code),
    version: String(questionnaire.version),
    name: nameFromCode(questionnaire.code),
    title: questionnaire.title,
    status: "active",
    item: questionnaire.items.map(toFhirItem),
  };
}

// The API stores an answer for every linkId (SPEC §4), so a missing or
// wrongly typed one means the row did not come through the API. The error
// names the linkId only, never the value.
function answersFor(item: QuestionnaireItem, answers: ResponseAnswers): FhirAnswer[] {
  const value = answers[item.linkId];
  if (item.type === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value)) {
      throw new Error(`Response has no whole-number answer for "${item.linkId}"`);
    }
    return [{ valueInteger: value }];
  }
  if (value === undefined || typeof value === "number") {
    throw new Error(`Response has no list of exercise ids for "${item.linkId}"`);
  }
  return value.map((id) => ({ valueString: id }));
}

/**
 * A response row, answered against `questionnaire` (the exact version it
 * points at), as a FHIR R4 `QuestionnaireResponse`.
 */
export function toFhirQuestionnaireResponse(
  response: ResponseForFhir,
  questionnaire: Questionnaire,
  baseUrl: string,
): FhirQuestionnaireResponse {
  const item: FhirQuestionnaireResponseItem[] = [];
  for (const questionnaireItem of questionnaire.items) {
    const answer = answersFor(questionnaireItem, response.answers);
    if (answer.length > 0) item.push({ linkId: questionnaireItem.linkId, answer });
  }
  return {
    resourceType: "QuestionnaireResponse",
    status: "completed",
    questionnaire: `${canonicalUrl(baseUrl, questionnaire.code)}|${questionnaire.version}`,
    subject: { reference: `Patient/${response.patientProfileId}` },
    authored: response.submittedAt.toISOString(),
    item,
  };
}
