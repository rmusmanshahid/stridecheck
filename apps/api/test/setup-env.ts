import { afterAll } from "vitest";
import { testDatabaseUrl } from "./test-database.ts";

// Vitest setupFiles: runs in each test file's context before the file is
// imported. src/lib/db.ts reads DATABASE_URL when it is first imported, so
// pointing it at the test database here is enough; the app code is unchanged.
// config.ts loads the root .env later, but loadEnvFile never overrides a
// variable that is already set.
process.env["DATABASE_URL"] = testDatabaseUrl();

afterAll(async () => {
  const { prisma } = await import("../src/lib/db.ts");
  await prisma.$disconnect();
});
