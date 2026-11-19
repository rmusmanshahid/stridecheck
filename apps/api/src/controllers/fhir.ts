import { toFhirQuestionnaire, toFhirQuestionnaireResponse } from "@stridecheck/shared";
import type { Questionnaire } from "@stridecheck/shared";
import type { RequestHandler, Response } from "express";
import { getConfig } from "../lib/config.ts";
import { prisma } from "../lib/db.ts";
import { HttpError, parseWith } from "../lib/errors.ts";
import { sessionOf } from "../middleware/auth.ts";
import { fhirResponseParams, storedAnswers } from "../schemas/fhir.ts";
import { questionnaireParams, readStored, storedItems } from "../schemas/questionnaires.ts";

// GET /fhir/Questionnaire/:code and GET /fhir/QuestionnaireResponse/:responseId
// (SPEC §4 and §5), clinicians only. Rows are converted on request by the
// mapping in packages/shared; nothing is stored in FHIR form. Errors keep the
// API's usual error shape.

const FHIR_JSON = "application/fhir+json";

const questionnaireSelect = { code: true, version: true, title: true, items: true } as const;

type QuestionnaireRow = { code: string; version: number; title: string; items: unknown };

function questionnaireOf(row: QuestionnaireRow): Questionnaire {
  return {
    code: row.code,
    version: row.version,
    title: row.title,
    items: readStored(storedItems, row.items, "questionnaire items"),
  };
}

function sendFhir(res: Response, resource: object): void {
  res.type(FHIR_JSON).json(resource);
}

// GET /fhir/Questionnaire/:code: the highest active version, as on
// GET /questionnaires/:code.
export const getFhirQuestionnaire: RequestHandler = async (req, res) => {
  const { code } = parseWith(questionnaireParams, req.params);
  const row = await prisma.questionnaire.findFirst({
    where: { code, isActive: true },
    orderBy: { version: "desc" },
    select: questionnaireSelect,
  });
  if (!row) {
    throw new HttpError(404, "NOT_FOUND", "Questionnaire not found");
  }
  sendFhir(res, toFhirQuestionnaire(questionnaireOf(row), getConfig().fhirBaseUrl));
};

// GET /fhir/QuestionnaireResponse/:responseId. The response's patient must be
// assigned to the signed-in clinician. That condition is part of the query, so
// a response that is someone else's or does not exist is 403 either way, as on
// the other clinician routes. The resource points at the exact questionnaire
// version the patient answered, not the active one.
export const getFhirQuestionnaireResponse: RequestHandler = async (req, res) => {
  const { responseId } = parseWith(fhirResponseParams, req.params);
  const row = await prisma.response.findFirst({
    where: { id: responseId, patientProfile: { clinicianUserId: sessionOf(res).userId } },
    select: {
      patientProfileId: true,
      submittedAt: true,
      answers: true,
      questionnaire: { select: questionnaireSelect },
    },
  });
  if (!row) {
    throw new HttpError(403, "FORBIDDEN", "Not allowed");
  }
  const response = {
    patientProfileId: row.patientProfileId,
    submittedAt: row.submittedAt,
    answers: readStored(storedAnswers, row.answers, "answers"),
  };
  sendFhir(res, toFhirQuestionnaireResponse(response, questionnaireOf(row.questionnaire), getConfig().fhirBaseUrl));
};
