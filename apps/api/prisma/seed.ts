import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db.ts";

// Demo credentials, shown on the login page. Synthetic accounts only.
const DEMO_PASSWORD = "stridecheck-demo";
const BCRYPT_COST = 12;

async function guardProduction(): Promise<void> {
  if (process.env["NODE_ENV"] !== "production") return;
  if (process.env["SEED_FORCE"] === "1") return;
  const users = await prisma.user.count();
  if (users > 0) {
    throw new Error(
      "Refusing to seed: NODE_ENV is production and the database already has users. " +
        "Seeding wipes every table, including the audit log. Set SEED_FORCE=1 to do it anyway.",
    );
  }
}

async function seed(): Promise<void> {
  await guardProduction();

  // This is the only place AuditLog is ever cleared. The app treats it as
  // append-only; the seed wipes it because seeding replaces all demo data,
  // and the foreign keys (RESTRICT) mean users cannot go while audit rows
  // still point at them.
  await prisma.$executeRaw`
    TRUNCATE TABLE "Alert", "AlertRule", "AuditLog", "ExercisePlan", "Response",
      "Questionnaire", "PatientProfile", "User"
    CASCADE
  `;

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST);

  const clinician = await prisma.user.create({
    data: {
      email: "dr.khan@example.test",
      passwordHash,
      role: "CLINICIAN",
      displayName: "Dr Test Khan",
    },
  });

  const startedAt = new Date();
  startedAt.setUTCDate(startedAt.getUTCDate() - 30);

  await prisma.user.create({
    data: {
      email: "patient.one@example.test",
      passwordHash,
      role: "PATIENT",
      displayName: "Test Patient One",
      patientProfile: {
        create: {
          clinicianUserId: clinician.id,
          pathway: "Post-surgical knee rehab",
          patientRef: "SC-0001",
          startedAt,
        },
      },
    },
  });

  console.log("Seed complete: 1 clinician, 1 patient (SC-0001).");
}

try {
  await seed();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Seed failed");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
