import type { Response } from "express";
import type { z } from "zod";

// SPEC §4: every error response is { error: { code, message, details } }.

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "ALREADY_SUBMITTED_TODAY"
  | "ALREADY_ACKNOWLEDGED"
  | "INTERNAL_ERROR";

export type ErrorDetail = { field: string; message: string };

export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: ErrorDetail[];

  constructor(status: number, code: ErrorCode, message: string, details: ErrorDetail[] = []) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details: ErrorDetail[] = [],
): void {
  res.status(status).json({ error: { code, message, details } });
}

// Validates input against a zod schema; on failure throws a 400 whose details
// name each field and zod's message (which describes the rule, not the value).
export function parseWith<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.flatMap((issue): ErrorDetail[] =>
    issue.code === "unrecognized_keys"
      ? issue.keys.map((key) => ({ field: [...issue.path, key].join("."), message: "Unknown field" }))
      : [{ field: issue.path.join(".") || "(body)", message: issue.message }],
  );
  throw new HttpError(400, "VALIDATION_ERROR", "Request validation failed", details);
}
