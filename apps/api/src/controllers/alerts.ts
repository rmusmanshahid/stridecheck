import type { RequestHandler } from "express";
import { z } from "zod";
import { parseWith } from "../lib/errors.ts";
import { sessionOf } from "../middleware/auth.ts";
import { acknowledgeAlert } from "../services/alerts.ts";

const alertParams = z.strictObject({ id: z.uuid() });

// POST /alerts/:id/acknowledge: 200 with the acknowledged alert; 403 unless
// the alert belongs to one of the caller's patients; 409 if already done.
export const acknowledge: RequestHandler = async (req, res) => {
  const { id } = parseWith(alertParams, req.params);
  res.json(await acknowledgeAlert(sessionOf(res).userId, id));
};
