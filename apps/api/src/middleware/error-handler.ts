import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError, sendError } from "../lib/errors.ts";
import { errorFields, logger } from "../lib/logger.ts";

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, "NOT_FOUND", "Not found");
};

// express.json() rejects bad bodies with a client error that has `expose: true`,
// a 4xx `status` and a `type` such as "entity.parse.failed" or "entity.too.large".
function bodyParserError(error: unknown): { status: number; type: string } | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const { expose, status, type } = error as { expose?: unknown; status?: unknown; type?: unknown };
  if (expose !== true || typeof status !== "number" || status < 400 || status > 499) return undefined;
  return { status, type: typeof type === "string" ? type : "" };
}

const BODY_ERROR_MESSAGES: Record<string, string> = {
  "entity.parse.failed": "Request body is not valid JSON",
  "entity.too.large": "Request body is too large",
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    sendError(res, error.status, error.code, error.message, error.details);
    return;
  }
  const bodyError = bodyParserError(error);
  if (bodyError) {
    const message = BODY_ERROR_MESSAGES[bodyError.type] ?? "Request body could not be read";
    sendError(res, bodyError.status, "VALIDATION_ERROR", message);
    return;
  }
  // Never send the underlying message or stack to the client.
  logger.error("unhandled error", errorFields(error));
  sendError(res, 500, "INTERNAL_ERROR", "Something went wrong");
};
