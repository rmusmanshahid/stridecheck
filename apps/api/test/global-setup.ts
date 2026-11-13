import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { testDatabaseUrl } from "./test-database.ts";

// Vitest globalSetup: runs once per `vitest run`, in its own process, before
// any test file. Applies the committed migrations to the test database.
// Prisma's output is shown only if the migration fails.
export default function setup(): void {
  const url = testDatabaseUrl();
  try {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
      stdio: "pipe",
    });
  } catch (error) {
    const output = (error as { stderr?: Buffer; stdout?: Buffer }) ?? {};
    process.stderr.write(output.stdout ?? "");
    process.stderr.write(output.stderr ?? "");
    throw new Error("prisma migrate deploy failed against the test database", { cause: error });
  }
}
