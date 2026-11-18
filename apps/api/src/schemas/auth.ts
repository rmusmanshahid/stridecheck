import { z } from "zod";

// Request (moved unchanged from controllers/auth.ts in S4.1).
export const loginBody = z.strictObject({
  email: z.email(),
  password: z.string().min(1),
});

// Response: POST /auth/login and GET /auth/me.
export const sessionUser = z
  .strictObject({
    id: z.uuid(),
    role: z.enum(["PATIENT", "CLINICIAN"]),
    displayName: z.string(),
  })
  .meta({ id: "SessionUser" });
