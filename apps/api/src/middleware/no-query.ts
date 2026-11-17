import type { RequestHandler } from "express";
import { z } from "zod";
import { parseWith } from "../lib/errors.ts";

// SPEC §6: every query string is validated with zod and unknown fields are
// rejected. Routes that take no query parameters use this, so any parameter is
// an unknown field: 400 in the usual error shape, one detail per parameter.
// Routes that do take parameters validate them with their own schema instead.
const noParameters = z.strictObject({});

export const noQuery: RequestHandler = (req, _res, next) => {
  parseWith(noParameters, req.query);
  next();
};
