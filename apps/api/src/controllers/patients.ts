import type { RequestHandler } from "express";
import { z } from "zod";
import { prisma } from "../lib/db.ts";
import { HttpError, parseWith } from "../lib/errors.ts";
import { type Notifier, notifyAll } from "../lib/notifier.ts";
import { sessionOf } from "../middleware/auth.ts";
import { listPatientAlerts } from "../services/alerts.ts";
import { submitCheckIn } from "../services/check-in.ts";

// The patient's own routes, under /patients/me (patients never see alerts),
// and the clinician's routes on one assigned patient, under /patients/:id.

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

// --- Clinician routes on one patient ---------------------------------------
// The patient must be assigned to the signed-in clinician. That condition is
// part of each query's where clause; no row means 403, whether the patient is
// someone else's or does not exist (the API does not reveal which).

const patientParams = z.strictObject({ id: z.uuid() });
const alertsQuery = z.strictObject({ status: z.enum(["OPEN", "ACKNOWLEDGED"]).optional() });
const forbidden = () => new HttpError(403, "FORBIDDEN", "Not allowed");

// GET /patients/:id: the patient's profile. Writes the PATIENT_VIEWED audit
// row in the same transaction as the read.
export const getPatient: RequestHandler = async (req, res) => {
  const { id } = parseWith(patientParams, req.params);
  const clinicianUserId = sessionOf(res).userId;
  const profile = await prisma.$transaction(async (tx) => {
    const found = await tx.patientProfile.findFirst({
      where: { id, clinicianUserId },
      select: {
        id: true,
        patientRef: true,
        pathway: true,
        startedAt: true,
        user: { select: { displayName: true } },
        exercisePlan: { select: { items: true } },
      },
    });
    if (!found) throw forbidden();
    // `meta` holds ids and codes only (SPEC §4); nothing more is needed here.
    await tx.auditLog.create({
      data: { actorUserId: clinicianUserId, action: "PATIENT_VIEWED", entityType: "PatientProfile", entityId: id, meta: {} },
    });
    return found;
  });
  res.json({
    id: profile.id,
    patientRef: profile.patientRef,
    name: profile.user.displayName,
    pathway: profile.pathway,
    startedAt: profile.startedAt.toISOString(),
    exercisePlan: profile.exercisePlan?.items ?? [],
  });
};

// GET /patients/:id/responses?from=&to=: the patient's responses, newest first.
export const listPatientResponses: RequestHandler = async (req, res) => {
  const { id } = parseWith(patientParams, req.params);
  const { from, to } = parseWith(responsesQuery, req.query);
  const profile = await prisma.patientProfile.findFirst({
    where: { id, clinicianUserId: sessionOf(res).userId },
    select: {
      responses: {
        where: {
          checkInDate: {
            ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
            ...(to ? { lte: new Date(`${to}T00:00:00Z`) } : {}),
          },
        },
        orderBy: { checkInDate: "desc" },
        select: { id: true, submittedAt: true, checkInDate: true, totalScore: true, answers: true },
      },
    },
  });
  if (!profile) throw forbidden();
  res.json(profile.responses.map(responseBody));
};

// GET /patients/:id/alerts?status=: the patient's alerts, newest first.
export const listPatientAlertsHandler: RequestHandler = async (req, res) => {
  const { id } = parseWith(patientParams, req.params);
  const { status } = parseWith(alertsQuery, req.query);
  res.json(await listPatientAlerts(sessionOf(res).userId, id, status));
};
