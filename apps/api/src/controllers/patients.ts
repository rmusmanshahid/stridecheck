import type { RequestHandler } from "express";
import { z } from "zod";
import { prisma } from "../lib/db.ts";
import { HttpError, parseWith } from "../lib/errors.ts";
import { type Notifier, notifyAll } from "../lib/notifier.ts";
import { sessionOf } from "../middleware/auth.ts";
import { submitCheckIn } from "../services/check-in.ts";

// The patient's own routes, under /patients/me. Patients never see alerts.

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

type ResponseRow = { id: string; submittedAt: Date; checkInDate: Date | string; totalScore: number; answers: unknown };

function responseBody(response: ResponseRow) {
  return {
    id: response.id,
    submittedAt: response.submittedAt.toISOString(),
    checkInDate: typeof response.checkInDate === "string" ? response.checkInDate : dateOnly(response.checkInDate),
    totalScore: response.totalScore,
    answers: response.answers,
  };
}

async function ownProfileId(userId: string): Promise<string> {
  const profile = await prisma.patientProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) {
    throw new HttpError(404, "NOT_FOUND", "Patient profile not found");
  }
  return profile.id;
}

// GET /patients/me: profile, pathway and exercise plan.
export const getMyProfile: RequestHandler = async (_req, res) => {
  const profile = await prisma.patientProfile.findUnique({
    where: { userId: sessionOf(res).userId },
    include: { user: { select: { displayName: true } }, exercisePlan: true },
  });
  if (!profile) {
    throw new HttpError(404, "NOT_FOUND", "Patient profile not found");
  }
  res.json({
    patientRef: profile.patientRef,
    displayName: profile.user.displayName,
    pathway: profile.pathway,
    startedAt: profile.startedAt.toISOString(),
    exercisePlan: profile.exercisePlan?.items ?? [],
  });
};

// Optional London dates ("YYYY-MM-DD"), both inclusive, on checkInDate.
const responsesQuery = z
  .strictObject({ from: z.iso.date().optional(), to: z.iso.date().optional() })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "from must not be after to",
    path: ["from"],
  });

// GET /patients/me/responses?from=&to=: own responses, newest first.
export const listMyResponses: RequestHandler = async (req, res) => {
  const { from, to } = parseWith(responsesQuery, req.query);
  const patientProfileId = await ownProfileId(sessionOf(res).userId);
  const responses = await prisma.response.findMany({
    where: {
      patientProfileId,
      checkInDate: {
        ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T00:00:00Z`) } : {}),
      },
    },
    orderBy: { checkInDate: "desc" },
  });
  res.json(responses.map(responseBody));
};

// POST /patients/me/responses: today's check-in. The service validates, saves
// and runs the rules in one transaction; notifications go out once it has
// committed, and a failed send does not undo the 201.
export function submitResponse(notifier: Notifier): RequestHandler {
  return async (req, res) => {
    const { response, alerts } = await submitCheckIn(sessionOf(res).userId, req.body);
    await notifyAll(notifier, alerts);
    res.status(201).json(responseBody(response));
  };
}
