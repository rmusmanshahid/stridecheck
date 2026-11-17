// A logger that cannot print names, emails, passwords, tokens or answers:
// only the fields below are written, anything else is dropped. Messages are
// fixed strings from the code; never interpolate request data into them.

const ALLOWED_FIELDS = [
  "userId",
  "patientRef",
  "ruleCode",
  "role",
  "method",
  "path",
  "status",
  "durationMs",
  "port",
  "errorName",
  "errorCode",
  "frames",
] as const;

type LogField = (typeof ALLOWED_FIELDS)[number];
type LogValue = string | number | boolean | readonly string[];
export type LogFields = Partial<Record<LogField, LogValue>>;

const allowed: ReadonlySet<string> = new Set(ALLOWED_FIELDS);

function write(level: "info" | "warn" | "error", msg: string, fields: LogFields = {}): void {
  // Vitest sets NODE_ENV=test; keep test output readable.
  if (process.env["NODE_ENV"] === "test") return;
  const safe: Record<string, LogValue> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (allowed.has(key) && value !== undefined) safe[key] = value;
  }
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...safe });
  if (level === "info") process.stdout.write(`${line}\n`);
  else process.stderr.write(`${line}\n`);
}

export const logger = {
  info: (msg: string, fields?: LogFields) => write("info", msg, fields),
  warn: (msg: string, fields?: LogFields) => write("warn", msg, fields),
  error: (msg: string, fields?: LogFields) => write("error", msg, fields),
};

// Error messages can carry data (Prisma prints query arguments in them), so
// only the error's class, its code and its stack frames are logged.
export function errorFields(error: unknown): LogFields {
  if (!(error instanceof Error)) return { errorName: typeof error };
  const code = (error as { code?: unknown }).code;
  const frames = (error.stack ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("at "))
    .slice(0, 5);
  return {
    errorName: error.name,
    ...(typeof code === "string" ? { errorCode: code } : {}),
    frames,
  };
}
