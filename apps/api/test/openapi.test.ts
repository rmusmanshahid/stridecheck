import type { Express } from "express";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.ts";
import { openApiDocument } from "../src/lib/openapi.ts";
import { sessionUser } from "../src/schemas/auth.ts";
import { patientListRow } from "../src/schemas/clinicians.ts";
import { checkInRow } from "../src/schemas/patients.ts";
import { type CheckInSetup, createCheckInSetup, loginAs, resetDatabase } from "./helpers.ts";

// The OpenAPI document (S4.1): it covers exactly the routes the app mounts,
// the Swagger UI page loads, and real responses match the documented schemas.

type Layer = {
  handle?: { stack?: Layer[] };
  route?: { path: string; methods: Record<string, boolean> };
  path?: string;
  match(path: string): boolean;
};

// Example values for the documented path parameters.
const SAMPLE_PARAMS: Record<string, string> = {
  id: "00000000-0000-4000-8000-000000000000",
  code: "daily-rehab-checkin",
};

let app: Express;
let setup: CheckInSetup;

beforeAll(async () => {
  await resetDatabase();
  setup = await createCheckInSetup();
  app = createApp({ notifier: { notify: vi.fn().mockResolvedValue(undefined) } });
});

describe("OpenAPI document", () => {
  it("documents every route the app mounts, and nothing it does not", () => {
    // The routers mounted on the app, and the routes inside each, as Express
    // itself holds them. Documented paths are matched with Express's own matching.
    const routers = ((app as unknown as { router: { stack: Layer[] } }).router.stack).filter((layer) => layer.handle?.stack);
    const mounted = new Map<string, string>();
    routers.forEach((router, r) =>
      router.handle!.stack!.forEach((layer, l) => {
        if (!layer.route) return;
        for (const method of Object.keys(layer.route.methods)) {
          mounted.set(`${r}:${l}:${method}`, `${method.toUpperCase()} …${layer.route.path} (router ${r})`);
        }
      }),
    );

    const documentedButNotMounted: string[] = [];
    for (const [path, item] of Object.entries(openApiDocument().paths ?? {})) {
      for (const method of Object.keys(item ?? {})) {
        const concrete = path.replace(/\{(\w+)\}/g, (_, name: string) => SAMPLE_PARAMS[name] ?? "x");
        let found: string | undefined;
        routers.forEach((router, r) => {
          if (found || !router.match(concrete)) return;
          const rest = concrete.slice(router.path!.length) || "/";
          router.handle!.stack!.forEach((layer, l) => {
            if (!found && layer.route?.methods[method] && layer.match(rest)) found = `${r}:${l}:${method}`;
          });
        });
        if (found) mounted.delete(found);
        else documentedButNotMounted.push(`${method.toUpperCase()} ${path}`);
      }
    }

    expect(documentedButNotMounted).toEqual([]);
    expect([...mounted.values()]).toEqual([]); // mounted but not documented
  });

  it("serves the Swagger UI page at /api/v1/docs without a redirect, with its assets", async () => {
    const page = await request(app).get("/api/v1/docs");

    expect(page.status).toBe(200);
    expect(page.headers["content-type"]).toMatch(/^text\/html/);
    const assets = [...page.text.matchAll(/(?:href|src)="(\/api\/v1\/docs\/[^"]+)"/g)].map((match) => match[1]!);
    expect(assets).toEqual([
      "/api/v1/docs/swagger-ui.css",
      "/api/v1/docs/swagger-ui-bundle.js",
      "/api/v1/docs/swagger-ui-standalone-preset.js",
      "/api/v1/docs/swagger-ui-init.js",
    ]);
    for (const asset of assets) {
      const res = await request(app).get(asset);
      expect(res.status, asset).toBe(200);
    }
    const init = await request(app).get("/api/v1/docs/swagger-ui-init.js");
    expect(init.text).toContain("StrideCheck API");
  });

  it("documents responses that match what three routes really return", async () => {
    const patientCookie = await loginAs(app, setup.patient.email, setup.patient.password);
    const clinicianCookie = await loginAs(app, setup.clinician.email, setup.clinician.password);
    const matches = (schema: z.ZodType, body: unknown) => {
      const result = schema.safeParse(body);
      return result.success ? "ok" : z.prettifyError(result.error);
    };

    const me = await request(app).get("/api/v1/auth/me").set("Cookie", patientCookie);
    const checkIn = await request(app)
      .post("/api/v1/patients/me/responses")
      .set("Cookie", patientCookie)
      .send({ pain: 4, fatigue: 3, mobility: 2, exercises: ["heel-slides"] });
    const patients = await request(app).get("/api/v1/clinicians/me/patients").set("Cookie", clinicianCookie);

    expect([me.status, checkIn.status, patients.status]).toEqual([200, 201, 200]);
    expect(matches(sessionUser, me.body)).toBe("ok");
    expect(matches(checkInRow, checkIn.body)).toBe("ok");
    expect(matches(z.array(patientListRow).min(1), patients.body)).toBe("ok");
  });
});
