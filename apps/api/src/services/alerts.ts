import { prisma } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";
import type { AlertRuleCode, AlertStatus } from "../generated/prisma/enums.ts";

// A patient's alerts, for the clinician the patient is assigned to (SPEC §4).
// Ownership is part of every query's where clause. An alert or patient that
// does not exist and one assigned to another clinician both give 403, so the
// API never reveals whether an id exists.

export type AlertBody = {
  id: string;
  ruleCode: AlertRuleCode;
  status: AlertStatus;
  createdAt: string;
  responseId: string;
  checkInDate: string;
  totalScore: number;
  acknowledgedAt: string | null;
};

const alertSelect = {
  id: true,
  status: true,
  createdAt: true,
  acknowledgedAt: true,
  rule: { select: { code: true } },
  response: { select: { id: true, checkInDate: true, totalScore: true } },
} as const;

type AlertRow = {
  id: string;
  status: AlertStatus;
  createdAt: Date;
  acknowledgedAt: Date | null;
  rule: { code: AlertRuleCode };
  response: { id: string; checkInDate: Date; totalScore: number };
};

function alertBody(alert: AlertRow): AlertBody {
  return {
    id: alert.id,
    ruleCode: alert.rule.code,
    status: alert.status,
    createdAt: alert.createdAt.toISOString(),
    responseId: alert.response.id,
    checkInDate: alert.response.checkInDate.toISOString().slice(0, 10),
    totalScore: alert.response.totalScore,
    acknowledgedAt: alert.acknowledgedAt ? alert.acknowledgedAt.toISOString() : null,
  };
}

const forbidden = () => new HttpError(403, "FORBIDDEN", "Not allowed");

// GET /patients/:id/alerts?status=: newest first.
export async function listPatientAlerts(
  clinicianUserId: string,
  patientProfileId: string,
  status?: AlertStatus,
): Promise<AlertBody[]> {
  const profile = await prisma.patientProfile.findFirst({
    where: { id: patientProfileId, clinicianUserId },
    select: {
      alerts: {
        where: status ? { status } : {},
        orderBy: { createdAt: "desc" },
        select: alertSelect,
      },
    },
  });
  if (!profile) throw forbidden();
  return profile.alerts.map(alertBody);
}

// POST /alerts/:id/acknowledge. One conditional update moves the alert from
// OPEN to ACKNOWLEDGED only if it belongs to one of the caller's patients and
// is still open, so of two clinicians acknowledging at once exactly one wins.
// The audit row is written in the same transaction.
export async function acknowledgeAlert(clinicianUserId: string, alertId: string, now = new Date()): Promise<AlertBody> {
  return prisma.$transaction(async (tx) => {
    const owned = { id: alertId, patientProfile: { clinicianUserId } };
    const { count } = await tx.alert.updateMany({
      where: { ...owned, status: "OPEN" },
      data: { status: "ACKNOWLEDGED", acknowledgedByUserId: clinicianUserId, acknowledgedAt: now },
    });
    if (count === 0) {
      const existing = await tx.alert.findFirst({ where: owned, select: { id: true } });
      if (!existing) throw forbidden();
      throw new HttpError(409, "ALREADY_ACKNOWLEDGED", "This alert has already been acknowledged");
    }

    const alert = await tx.alert.findFirstOrThrow({ where: owned, select: alertSelect });
    // `meta` holds codes only (SPEC §4).
    await tx.auditLog.create({
      data: {
        actorUserId: clinicianUserId,
        action: "ALERT_ACKNOWLEDGED",
        entityType: "Alert",
        entityId: alert.id,
        meta: { ruleCode: alert.rule.code },
      },
    });
    return alertBody(alert);
  });
}
