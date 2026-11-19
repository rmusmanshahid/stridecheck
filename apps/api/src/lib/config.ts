import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Same rule as prisma.config.ts: load the repo-root .env for local work if it
// exists; variables already set in the environment (CI, Railway) win.
const rootEnvFile = fileURLToPath(new URL("../../../../.env", import.meta.url));
if (existsSync(rootEnvFile)) {
  process.loadEnvFile(rootEnvFile);
}

export type AppConfig = {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  jwtSecret: string;
  webOrigin: string;
  trustProxyHops: number;
  // The base of the FHIR canonical URLs, e.g. "<origin>/api/v1" (SPEC §5);
  // no trailing slash. Required in production.
  fhirBaseUrl: string;
  // Where alert notifications are published in production. Required there;
  // locally and in tests the console notifier is used and this may be unset.
  sns: { topicArn: string; region: string } | undefined;
};

const MIN_JWT_SECRET_LENGTH = 32;

// Error messages name the variable, never its value.
function readInteger(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}`);
  }
  return value;
}

function readConfig(): AppConfig {
  const nodeEnv = process.env["NODE_ENV"] || "development";

  const jwtSecret = process.env["JWT_SECRET"] ?? "";
  if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set and at least ${MIN_JWT_SECRET_LENGTH} characters`);
  }

  const isProduction = nodeEnv === "production";
  const snsTopicArn = process.env["SNS_TOPIC_ARN"] ?? "";
  const awsRegion = process.env["AWS_REGION"] ?? "";
  if (isProduction && (!snsTopicArn || !awsRegion)) {
    throw new Error("SNS_TOPIC_ARN and AWS_REGION must be set in production");
  }
  const fhirBaseUrl = (process.env["FHIR_BASE_URL"] ?? "").replace(/\/+$/, "");
  if (isProduction && !fhirBaseUrl) {
    throw new Error("FHIR_BASE_URL must be set in production");
  }

  return {
    nodeEnv,
    isProduction,
    port: readInteger("PORT", 3001, 1, 65535),
    jwtSecret,
    webOrigin: process.env["WEB_ORIGIN"] || "http://localhost:3000",
    trustProxyHops: readInteger("TRUST_PROXY_HOPS", 0, 0, 10),
    fhirBaseUrl: fhirBaseUrl || "http://localhost:3000/api/v1",
    sns: snsTopicArn && awsRegion ? { topicArn: snsTopicArn, region: awsRegion } : undefined,
  };
}

let cached: AppConfig | undefined;

// Read and validated on first use; createApp() calls this so a bad config
// stops the server at startup.
export function getConfig(): AppConfig {
  cached ??= readConfig();
  return cached;
}

// Kept separate from getConfig() so scripts that only need the database (the
// seed) do not require JWT_SECRET.
export function databaseUrl(): string {
  const url = process.env["DATABASE_URL"];
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  return url;
}
