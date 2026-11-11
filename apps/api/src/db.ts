import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";

// Same rule as prisma.config.ts: load the repo-root .env for local work if it
// exists; variables already set in the environment (CI, Railway) win.
const rootEnvFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(rootEnvFile)) {
  process.loadEnvFile(rootEnvFile);
}

const connectionString = process.env["DATABASE_URL"];
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

// The single Prisma client for the API and its scripts. Prisma 7 needs a
// driver adapter to create a client.
export const prisma = new PrismaClient({
  adapter: new PrismaPg(connectionString),
});
