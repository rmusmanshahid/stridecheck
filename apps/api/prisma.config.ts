import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

// Prisma 7 does not load .env files itself. For local work, load the repo-root
// .env if present; variables already set in the environment (e.g. CI) win.
const rootEnvFile = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnvFile)) {
  process.loadEnvFile(rootEnvFile);
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // process.env instead of env(): env() throws when DATABASE_URL is unset,
    // which would break `prisma generate` on CI installs without a database.
    url: process.env["DATABASE_URL"],
  },
});
