// The one fetch helper. Every call goes to a relative /api/... path on the web
// app (same origin), which next.config rewrites to the API. The session cookie
// is httpOnly: the browser sends it, this code never reads it.

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "ALREADY_SUBMITTED_TODAY"
  | "ALREADY_ACKNOWLEDGED"
  | "INTERNAL_ERROR"
  | "UNKNOWN";

// The API answered with an error status.
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

// The request never got an answer (offline, DNS, connection refused).
export class NetworkError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Could not reach the server", options);
    this.name = "NetworkError";
  }
}

type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function apiFetch<T>(path: `/api/${string}`, options: ApiOptions = {}): Promise<T> {
  const { method = "GET", body } = options;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    throw new NetworkError({ cause });
  }

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const error = (data as { error?: { code?: ApiErrorCode; message?: string } } | undefined)?.error;
    throw new ApiError(res.status, error?.code ?? "UNKNOWN", error?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}
