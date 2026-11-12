import { PrismaPg } from "@prisma/adapter-pg";
import { databaseUrl } from "./config.ts";
import { PrismaClient } from "../generated/prisma/client.ts";

// The single Prisma client for the API and its scripts. Prisma 7 needs a
// driver adapter to create a client. pg waits forever for a connection by
// default; the timeout lets the health check report a dead database.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: databaseUrl(),
    connectionTimeoutMillis: 5_000,
  }),
});
