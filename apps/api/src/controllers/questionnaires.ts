import type { RequestHandler } from "express";
import { prisma } from "../lib/db.ts";
import { HttpError, parseWith } from "../lib/errors.ts";
import { questionnaireParams } from "../schemas/questionnaires.ts";

// GET /questionnaires/:code: the highest active version, with its items.
export const getActiveQuestionnaire: RequestHandler = async (req, res) => {
  const { code } = parseWith(questionnaireParams, req.params);
  const questionnaire = await prisma.questionnaire.findFirst({
    where: { code, isActive: true },
    orderBy: { version: "desc" },
  });
  if (!questionnaire) {
    throw new HttpError(404, "NOT_FOUND", "Questionnaire not found");
  }
  res.json({
    code: questionnaire.code,
    version: questionnaire.version,
    title: questionnaire.title,
    items: questionnaire.items,
  });
};
