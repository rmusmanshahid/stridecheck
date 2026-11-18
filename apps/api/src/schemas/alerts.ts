import { z } from "zod";

// Request (moved unchanged from controllers/alerts.ts in S4.1).
export const alertParams = z.strictObject({ id: z.uuid() });

// Response: an alert on GET /patients/:id/alerts and POST /alerts/:id/acknowledge.
export const alertBody = z
  .strictObject({
    id: z.uuid(),
    ruleCode: z.enum(["SEVERE_ITEM", "WORSENING"]),
    status: z.enum(["OPEN", "ACKNOWLEDGED"]),
    createdAt: z.iso.datetime(),
    responseId: z.uuid(),
    checkInDate: z.iso.date(),
    totalScore: z.int(),
    acknowledgedAt: z.iso.datetime().nullable(),
  })
  .meta({ id: "Alert" });
