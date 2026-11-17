import {
  DAILY_REHAB_CHECKIN,
  checkInDate,
  evaluateSevereItem,
  evaluateWorsening,
  totalScore,
} from "@stridecheck/shared";
import type { QuestionnaireItem, ResponseAnswers } from "@stridecheck/shared";
import { z } from "zod";
import { Prisma } from "../generated/prisma/client.ts";
import type { AlertRuleCode } from "../generated/prisma/enums.ts";
import { prisma } from "../lib/db.ts";
import { HttpError, parseWith } from "../lib/errors.ts";
import type { AlertNotification } from "../lib/notifier.ts";

// A patient's daily check-in (SPEC §3 and §4): validate the answers against the
// active questionnaire and the patient's own exercise plan, score them, then in
// one transaction save the response, run the active alert rules, save an alert
// per rule that fired and write the audit row. Returns the saved response and
// the alerts to notify; sending the notifications is the caller's job, after
// this has committed.

export type SavedCheckIn = {
  id: string;
  submittedAt: Date;
  checkInDate: string; // "YYYY-MM-DD", the London date
  totalScore: number;
  answers: ResponseAnswers;
};

export type CheckInResult = {
  response: SavedCheckIn;
  alerts: AlertNotification[];
};

// Stored JSON is read through these schemas, so a malformed row stops the
// request with a 500 instead of being trusted.
const storedItems = z.array(
  z.discriminatedUnion("type", [
    z.object({ linkId: z.string(), text: z.string(), type: z.literal("integer"), min: z.int(), max: z.int() }),
    z.object({ linkId: z.string(), text: z.string(), type: z.literal("choice-multiple") }),
  ]),
);
const storedPlan = z.array(z.object({ id: z.string(), name: z.string(), targetPerDay: z.number() }));
const severeItemParams = z.object({ threshold: z.number() });
const worseningParams = z.object({ delta: z.number(), window: z.int().positive(), minPrior: z.int().nonnegative() });

function readStored<T extends z.ZodType>(schema: T, value: unknown, what: string): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Stored ${what} is not valid`);
  }
  return result.data;
}

// The request body: exactly the questionnaire's linkIds, nothing else. Scales
// are whole numbers within the item's range; `exercises` lists ids from the
// patient's plan, each at most once (it may be empty).
function answersSchema(items: readonly QuestionnaireItem[], planIds: readonly string[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const item of items) {
    shape[item.linkId] =
      item.type === "integer"
        ? z.int().min(item.min).max(item.max)
        : z
            .array(z.string().refine((id) => planIds.includes(id), "Not an exercise in your plan"))
            .refine((ids) => new Set(ids).size === ids.length, "Each exercise can be listed only once");
  }
  return z.strictObject(shape);
}

// One check-in per patient per London day is enforced by this constraint. Only
// a violation of it is the patient's "already checked in"; any other unique
// violation is a server error.
const PATIENT_DAY_CONSTRAINT = "Response_patientProfileId_checkInDate_key";

function isDuplicateCheckIn(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  const meta = error.meta as
    | { driverAdapterError?: { cause?: { constraint?: { index?: unknown } } }; target?: unknown }
    | undefined;
  // With the pg driver adapter, Prisma reports the constraint by name here.
  if (meta?.driverAdapterError?.cause?.constraint?.index === PATIENT_DAY_CONSTRAINT) return true;
  // Without an adapter, Prisma reports the constraint name or its fields in `target`.
  const target = meta?.target;
  return (
    target === PATIENT_DAY_CONSTRAINT ||
    (Array.isArray(target) && target.join(",") === "patientProfileId,checkInDate")
  );
}

export async function submitCheckIn(userId: string, body: unknown, now = new Date()): Promise<CheckInResult> {
  const profile = await prisma.patientProfile.findUnique({
    where: { userId },
    include: { exercisePlan: true },
  });
  if (!profile) {
    throw new HttpError(404, "NOT_FOUND", "Patient profile not found");
  }

  const questionnaire = await prisma.questionnaire.findFirst({
    where: { code: DAILY_REHAB_CHECKIN.code, isActive: true },
    orderBy: { version: "desc" },
  });
  if (!questionnaire) {
    throw new Error("No active questionnaire");
  }

  const items = readStored(storedItems, questionnaire.items, "questionnaire items");
  const planIds = profile.exercisePlan
    ? readStored(storedPlan, profile.exercisePlan.items, "exercise plan").map((exercise) => exercise.id)
    : [];
  // Validated above: every scale is a number, `exercises` an array of ids.
  const answers = parseWith(answersSchema(items, planIds), body) as ResponseAnswers;
  const total = totalScore(answers);
  const date = checkInDate(now);

  let saved: { id: string; fired: { id: string; code: AlertRuleCode }[] };
  try {
    saved = await prisma.$transaction(async (tx) => {
      const response = await tx.response.create({
        data: {
          patientProfileId: profile.id,
          questionnaireId: questionnaire.id,
          submittedAt: now,
          checkInDate: new Date(`${date}T00:00:00Z`),
          answers,
          totalScore: total,
        },
      });

      const rules = await tx.alertRule.findMany({
        where: { questionnaireId: questionnaire.id, isActive: true },
        orderBy: { code: "asc" },
      });
      const fired: { id: string; code: AlertRuleCode }[] = [];
      for (const rule of rules) {
        if (rule.code === "SEVERE_ITEM") {
          const params = readStored(severeItemParams, rule.params, "SEVERE_ITEM parameters");
          if (evaluateSevereItem(answers, params)) fired.push(rule);
        } else if (rule.code === "WORSENING") {
          const params = readStored(worseningParams, rule.params, "WORSENING parameters");
          // The most recent previous totals, newest first, regardless of dates;
          // today's response is excluded by id (SPEC §3).
          const previous = await tx.response.findMany({
            where: { patientProfileId: profile.id, id: { not: response.id } },
            orderBy: { checkInDate: "desc" },
            take: params.window,
            select: { totalScore: true },
          });
          const priorTotals = previous.map((earlier) => earlier.totalScore);
          if (evaluateWorsening(total, priorTotals, params)) fired.push(rule);
        }
      }

      for (const rule of fired) {
        await tx.alert.create({
          data: { patientProfileId: profile.id, responseId: response.id, ruleId: rule.id, status: "OPEN" },
        });
      }

      // `meta` holds ids and codes only (SPEC §4); the total is allowed there.
      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: "RESPONSE_SUBMITTED",
          entityType: "Response",
          entityId: response.id,
          meta: { totalScore: total },
        },
      });

      return { id: response.id, fired };
    });
  } catch (error) {
    if (isDuplicateCheckIn(error)) {
      throw new HttpError(409, "ALREADY_SUBMITTED_TODAY", "You have already checked in today");
    }
    throw error;
  }

  return {
    response: { id: saved.id, submittedAt: now, checkInDate: date, totalScore: total, answers },
    alerts: saved.fired.map((rule) => ({ patientRef: profile.patientRef, ruleCode: rule.code, totalScore: total })),
  };
}
