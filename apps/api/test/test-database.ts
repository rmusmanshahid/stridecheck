import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The one guard between the tests and a real database. Used by global-setup.ts
// (its own process) and setup-env.ts (each test worker); helpers.ts checks the
// connected database again before truncating.

const rootEnvFile = fileURLToPath(new URL("../../../.env", import.meta.url));

export function isTestDatabaseName(name: string): boolean {
  return name.endsWith("_test");
}

// Loads the repo-root .env if present (variables already set win) and returns
// TEST_DATABASE_URL. Throws, without echoing the URL, unless it is set and
// names a database ending in _test.
export function testDatabaseUrl(): string {
  if (existsSync(rootEnvFile)) {
    process.loadEnvFile(rootEnvFile);
  }
  const url = process.env["TEST_DATABASE_URL"];
  if (!url) {
    throw new Error("TEST_DATABASE_URL is not set; API tests need the stridecheck_test database");
  }
  let databaseName: string;
  try {
    databaseName = decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    throw new Error("TEST_DATABASE_URL is not a valid URL");
  }
  if (!isTestDatabaseName(databaseName)) {
    throw new Error("TEST_DATABASE_URL must name a database ending in _test");
  }
  return url;
}
