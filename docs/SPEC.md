# StrideCheck specification

This document fixes the scope. If a task seems to need something that is not described here, stop and ask before building it.

## 1. Purpose and scope

StrideCheck is a demonstration of a digitally supported rehabilitation pathway. Patients submit a short daily check-in (pain, fatigue, difficulty moving, each 0 to 10, plus which home exercises they completed). Clinicians see a list of their patients sorted by concern, with trend charts per patient and an alert when a score is severe or a patient is getting worse. Responses can be read out as FHIR R4 QuestionnaireResponse resources.

It is a demo on synthetic data. It is not clinical software, has no real users, and must say so in the UI and the README.

**Not in scope. Do not add any of these:** self-registration or password reset; a mobile app; messaging; video; AI or machine-learning risk models; licensed questionnaires; an admin UI; multi-tenancy; email beyond the single alert notification; scheduled jobs, except the nightly reseed of the live demo (§9); per-pathway questionnaires, thresholds or plans; a care-team model; refresh tokens; clinician enrolment of patients.

The deferred items in §12 are documented in the README as next steps. They are not to be built.

## 2. Stack and architecture

| Layer | Choice |
|---|---|
| Repo | pnpm 12 workspace: `apps/api`, `apps/web`, `packages/shared` |
| Runtime | Node 26 LTS (`.nvmrc`, `engines`); the API runs TypeScript directly with Node's type stripping, no build step |
| Language | TypeScript 6, strict |
| API | Express 5, Prisma 7 with `@prisma/adapter-pg` and `pg`, Postgres 16 |
| Validation and API docs | zod on every request body and query; `@asteasolutions/zod-to-openapi` generates the OpenAPI document from the same schemas; `swagger-ui-express` serves it |
| Auth | Email and password (bcrypt algorithm, cost 12, via `bcryptjs`), JWT in an httpOnly, Secure, SameSite=Lax cookie, 60-minute expiry, roles `PATIENT` and `CLINICIAN` |
| Web | Next.js 16 (App Router), React 19, Tailwind 4, Recharts, TanStack Query |
| Tests | Vitest 4 + Supertest (API); Vitest + React Testing Library + MSW (web); Playwright + `@axe-core/playwright` (end to end and accessibility) |
| CI | GitHub Actions: lint, typecheck, tests against a Postgres service container, build; Playwright on pull requests to `main` and on `main` |
| Hosting | Railway: Postgres, a private `api` service, a public `web` service and a `reseed` cron service, all built from Dockerfiles; deploys from `main` after CI passes. AWS SNS for the alert email only |
| Local | Docker Compose for Postgres (databases `stridecheck` and `stridecheck_test`); root `.env` from `.env.example`; seed script |

**Package responsibilities**
- `packages/shared`: types, the v1 questionnaire definition, scoring, alert rule functions, the check-in date helper, FHIR mapping. Pure functions only: no database, no Express, no React.
- `apps/api`: Prisma schema and migrations, seed, routes, auth, rule execution inside transactions, audit logging, notifier, OpenAPI.
- `apps/web`: pages, components, charts, the fetch helper, component tests, Playwright tests.

**Same-origin by design.** The browser talks only to the web app. `next.config` rewrites `/api/:path*` to `${API_INTERNAL_URL}/api/:path*` (`http://localhost:3001` locally, the API's private address in production). The web app calls relative `/api/v1/...` paths. There is no CORS in production; CORS is enabled only when `NODE_ENV` is not `production`, restricted to `WEB_ORIGIN`.

## 3. Data model

Implemented in `apps/api/prisma/schema.prisma` (migration `init`). Do not change the schema without asking.

```
User            id, email (unique), passwordHash, role (PATIENT|CLINICIAN), displayName, createdAt
PatientProfile  id, userId (unique -> User), clinicianUserId (-> User), pathway (text), patientRef (unique, e.g. "SC-0007"), startedAt
                index (clinicianUserId)
Questionnaire   id, code, version (int), title, items (JSON), isActive
                unique (code, version)
Response        id, patientProfileId (-> PatientProfile), questionnaireId (-> Questionnaire), submittedAt (timestamp),
                checkInDate (date, computed by the API in Europe/London), answers (JSON), totalScore (int), createdAt
                unique (patientProfileId, checkInDate)
                index (patientProfileId, submittedAt)
ExercisePlan    id, patientProfileId (unique -> PatientProfile), items (JSON: [{ id, name, targetPerDay }]), updatedAt
AlertRule       id, questionnaireId (-> Questionnaire), code (SEVERE_ITEM | WORSENING), params (JSON), isActive
Alert           id, patientProfileId, responseId, ruleId, status (OPEN|ACKNOWLEDGED), createdAt,
                acknowledgedByUserId (nullable), acknowledgedAt (nullable)
                index (patientProfileId, status)
AuditLog        id, actorUserId, action, entityType, entityId, at, meta (JSON)
```

Notes
- One clinician per patient (`clinicianUserId`). This is the assignment used for the clinician's list and for row-level authorisation.
- `pathway` is a display label only. It drives nothing.
- `patientRef` is the human-readable identifier shown on every clinician screen and used in logs, audit `meta` and notifications instead of names.
- Foreign keys use Prisma's defaults (`RESTRICT`; `SET NULL` for `acknowledgedByUserId`).
- `AuditLog` is append-only: rows are inserted, never updated or deleted, and no endpoint reads it. The one exception is the seed, which wipes every table including this one; in production that happens every night (§9).

**Questionnaire `daily-rehab-checkin`, version 1** (own design, illustrative; do not borrow wording from any published instrument)

| linkId | Text | Type |
|---|---|---|
| `pain` | "How much pain have you had today?" | integer 0 (none) to 10 (worst imaginable) |
| `fatigue` | "How tired have you felt today?" | integer 0 to 10 |
| `mobility` | "How difficult has it been to move around today?" | integer 0 (no difficulty) to 10 (could not move) |
| `exercises` | "Which exercises did you complete?" | multiple choice from the patient's `ExercisePlan.items` |

`Questionnaire.items` holds the definitions: `[{ linkId, text, type, min, max }, …]`. `Response.answers` holds values keyed by `linkId`: `{ "pain": 4, "fatigue": 6, "mobility": 3, "exercises": ["heel-slides", "quad-sets"] }`.

Higher is worse on every scale. `totalScore = pain + fatigue + mobility` (0 to 30).

**Alert rules** (rows in `AlertRule`, so thresholds are data)
- `SEVERE_ITEM`, params `{ "threshold": 8 }`: fires if any of pain, fatigue or mobility is at or above the threshold.
- `WORSENING`, params `{ "delta": 5, "window": 7, "minPrior": 3 }`: fires if today's total is at least `delta` above the mean of the previous totals, using at most the most recent `window` of them, excluding today, and only when at least `minPrior` exist.
- "No check-in for N days" is a badge computed when the clinician list is read (N ≥ 3). It is not an alert and there is no scheduled job.

**When a rule fires:** in the same transaction as the response insert, create one `Alert` (status `OPEN`) per rule that fired and one `AuditLog` row; after the transaction commits, send one notification per alert containing `patientRef`, the rule code and the total. No names, emails or answers.

**One check-in per day** is enforced by the unique constraint on `(patientProfileId, checkInDate)`. A Prisma `P2002` on insert becomes HTTP 409. `checkInDate` is the calendar date of `submittedAt` in `Europe/London`.

## 4. API

All routes are under `/api/v1`.

| Method | Path | Role | Behaviour |
|---|---|---|---|
| POST | `/auth/login` | public | bcrypt compare; generic failure message; rate limited to 5 failed attempts per 15 minutes per IP (successful logins are not counted); sets the JWT cookie |
| POST | `/auth/logout` | any | clears the cookie |
| GET | `/auth/me` | any | `{ id, role, displayName }` |
| GET | `/questionnaires/:code` | any | the active version with items |
| GET | `/patients/me` | PATIENT | profile, pathway, exercise plan |
| GET | `/patients/me/responses?from=&to=` | PATIENT | own responses, newest first |
| POST | `/patients/me/responses` | PATIENT | validates the body against the active questionnaire's items (every `linkId` present, integers within min and max, each exercise an id in the patient's plan, unknown fields rejected); computes `totalScore` and `checkInDate`; inserts, runs the rules, writes alerts and audit in one transaction; 201, or 409 if a check-in exists for the day |
| GET | `/clinicians/me/patients` | CLINICIAN | assigned patients with `patientRef`, name, pathway, `lastCheckInAt`, `latestTotal`, `trend` (up, down or flat against the previous response), `openAlerts`, `daysSinceCheckIn`, sorted by concern (below) |
| GET | `/patients/:id` | CLINICIAN | 403 unless assigned; writes audit `PATIENT_VIEWED` |
| GET | `/patients/:id/responses?from=&to=` | CLINICIAN | 403 unless assigned |
| GET | `/patients/:id/alerts?status=` | CLINICIAN | 403 unless assigned |
| POST | `/alerts/:id/acknowledge` | CLINICIAN | 403 unless assigned; `OPEN` → `ACKNOWLEDGED`, sets `acknowledgedByUserId` and `acknowledgedAt`; writes audit `ALERT_ACKNOWLEDGED`; 409 if already acknowledged |
| GET | `/fhir/Questionnaire/:code` | CLINICIAN | FHIR R4 `Questionnaire` |
| GET | `/fhir/QuestionnaireResponse/:responseId` | CLINICIAN | FHIR R4 `QuestionnaireResponse`; 403 unless assigned |
| GET | `/health` | public | `{ status, db }` after a database check |
| GET | `/docs`, `/openapi.json` | public | Swagger UI and the generated document |

**Concern sort for the clinician list:** open alerts most first; then days since last check-in most first; then latest total highest first; then trend, worsening before flat before improving. An open alert is one the rules created and no clinician has acknowledged. Patients never see alerts.

**Status codes:** 401 without a valid cookie; 403 for the wrong role or an unassigned patient; 400 for validation with field detail; 409 for a duplicate check-in or a second acknowledge; 429 when rate limited.

**Error shape, everywhere:** `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`. Never return passwords, tokens, stack traces or another patient's identity.

**Audit actions:** `RESPONSE_SUBMITTED` (meta `{ totalScore }`), `PATIENT_VIEWED`, `ALERT_ACKNOWLEDGED` (meta `{ ruleCode }`). Written in the same transaction as the action. `meta` holds ids and codes only.

**Notifier:** an interface with two implementations: console (local and tests) and AWS SNS (production, `@aws-sdk/client-sns`, topic from `SNS_TOPIC_ARN`). Chosen by environment.

## 5. FHIR export

Mapping functions live in `packages/shared/src/fhir.ts`: pure, unit tested, used by the two endpoints and by the validation script.

**Questionnaire →**
```json
{ "resourceType": "Questionnaire", "url": "<base>/fhir/Questionnaire/daily-rehab-checkin", "version": "1",
  "name": "...", "title": "...", "status": "active",
  "item": [{ "linkId": "pain", "text": "...", "type": "integer" }] }
```

**Response →**
```json
{ "resourceType": "QuestionnaireResponse", "status": "completed",
  "questionnaire": "<canonical url>|1", "subject": { "reference": "Patient/<patientProfileId>" },
  "authored": "<submittedAt ISO 8601>",
  "item": [{ "linkId": "pain", "answer": [{ "valueInteger": 4 }] },
           { "linkId": "exercises", "answer": [{ "valueString": "heel-slides" }, { "valueString": "quad-sets" }] }] }
```

The database stores nothing in FHIR form; the endpoints convert on request.

**Validation script** `scripts/fhir-roundtrip.ts`, run manually, never in CI, synthetic data only, against the public HAPI FHIR R4 test server (`https://hapi.fhir.org/baseR4`), in this order:
1. `POST …/QuestionnaireResponse/$validate`: the server-side validator; returns an `OperationOutcome`. Any issue of severity `error` is a mapping bug. Warnings are recorded.
2. `POST …/QuestionnaireResponse`: stores it; keep the returned id.
3. `GET …/QuestionnaireResponse/{id}`: compare items with what was sent.

Outputs are saved in `docs/fhir-validation.md`.

## 6. Security rules

- Passwords: bcrypt cost 12; login rate limited; the same generic error for unknown email and wrong password.
- Sessions: JWT (user id and role) in an httpOnly, Secure, SameSite=Lax cookie; 60-minute expiry; logout clears it. The web app never reads the token.
- Authorisation: role middleware on every route; every clinician route on a patient, alert or response checks `PatientProfile.clinicianUserId` equals the caller, and returns 403 otherwise. Each case is tested.
- Validation: zod on every body and query string; unknown fields rejected; integers bounded.
- Headers: helmet. No CORS in production (same-origin proxy).
- Audit: the three actions in §4.
- Logging: never log names, emails, passwords, tokens or answers. Use `patientRef` and ids. The same applies to notifications and error responses.
- Secrets: only in environment variables (`DATABASE_URL`, `JWT_SECRET`, `SNS_TOPIC_ARN`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`). Nothing secret in the repo; `.env.example` holds placeholders. The AWS key belongs to an IAM user whose only permission is `sns:Publish` on the one topic.
- Supply chain: pnpm blocks dependency install scripts by default; only `prisma` and `@prisma/engines` are approved in `pnpm-workspace.yaml`. Dependabot on; `pnpm audit` in CI as a warning.
- Data: synthetic only, with obviously fake names. Stated on the login page and in the README. Never enter or generate data that resembles a real person.
- Database: reached over the host's private network in production, SSL required.

## 7. Screens and accessibility

- `/login`: email and password with visible labels; a "demo accounts" box listing the seeded credentials; the banner "Demo with synthetic data. Not for clinical use. In an emergency call 999."
- `/patient`: today's check-in form: each scale a radio group 0 to 10 inside `fieldset`/`legend` with visible numbers and end labels; exercise checkboxes from the plan; Submit always enabled: submitting with a scale unanswered shows an error summary that takes focus and links to each unanswered group, plus an inline error on each of those fieldsets; Submit is disabled only while the request is in flight; success message in an `aria-live` region; the emergency banner. Below: three 14-day line charts, one per score (pain, fatigue, mobility), each with a text summary, and the exercise plan. Patients see no alerts and no interpretation of their scores.
- `/patient/history`: table of responses, newest first.
- `/clinician`: table of assigned patients in the concern order from §4. Columns, in this order: `patientRef`, open alerts (icon plus the word "Alert"), name, pathway, last check-in, latest total, trend (arrow plus text such as "worsening"), and a badge "No check-in for N days" when N ≥ 3.
- `/clinician/patients/[id]`: three 30-day charts (pain, fatigue, mobility), each with a text summary; the responses table; an alerts panel with an Acknowledge button per open alert; a "View as FHIR" link per response. `patientRef` is visible on the page.
- Shell: a skip link, a logical heading order, a header showing "Signed in as …" and a logout button. On load the app calls `/api/v1/auth/me` once (cached with TanStack Query), redirects by role, and sends a 401 to `/login`.

**Accessibility requirements**
- Every input has a visible label; grouped inputs use `fieldset`/`legend`.
- Everything is operable by keyboard with a visible focus indicator.
- Colour is never the only signal: alerts carry an icon and text; trends carry text.
- Charts have a text summary for screen readers (for example "Pain: 4, down from 6 last week").
- Contrast meets WCAG 2.1 AA.
- Wide tables scroll inside their own container; the page body never scrolls sideways.
- Automated check: axe via Playwright on `/login`, `/patient` and `/clinician`; CI fails on serious or critical violations. Findings and fixes are recorded in `docs/accessibility.md`.

## 8. Tests and CI

Numbered so tasks can refer to them.

**Unit, `packages/shared`**
1. `totalScore` sums the three items; rejects out-of-range and missing values.
2. `SEVERE_ITEM` fires at 8, not at 7; on any of the three items.
3. `WORSENING` fires with 3 or more prior totals when today ≥ mean + 5; not with 2; window truncates to 7; today excluded. Table-driven.
4. FHIR mapping produces the expected `resourceType`, `linkId`s and values; snapshot.

**API integration, `apps/api`, Supertest against `stridecheck_test`**
5. Login: success sets the cookie; wrong password 401 with the generic message; sixth failed attempt in the window 429.
6. Check-in: 201, stored, total computed; second the same day 409.
7. A severe check-in creates an `Alert` and an `AuditLog` row; the notifier is mocked and called once with no names.
8. Clinician list: assigned patients only; sort order; `daysSinceCheckIn` correct.
9. Clinician reads an unassigned patient: 403. Patient calls a clinician route: 403. No cookie: 401.
10. Acknowledge: status flips, `acknowledgedByUserId` set, audit written; second acknowledge 409.
11. FHIR endpoints return the mapped resource; 403 when unassigned.
12. Validation: `pain: 11` → 400 with field detail; unknown field → 400.

**Component, `apps/web`, React Testing Library + MSW**
13. Check-in form: submitting with a scale unanswered sends nothing and shows the error summary with focus on it; submits the right payload (answers only, no total); shows the success message.
14. Patient table row: shows the "Alert" text and icon when `openAlerts > 0`; shows the badge at 3 days.
15. Alerts panel: Acknowledge calls the API and removes the row.

**End to end, Playwright, `apps/web/e2e`, against the running stack**
16. Patient logs in, submits a severe score, sees the confirmation, logs out.
17. Clinician logs in, sees that patient at the top with an alert, opens the record, acknowledges, the alert count drops.
18. axe scan of `/login`, `/patient`, `/clinician`; fail on serious or critical.

**Rules for tests**
- Locate elements by role and label, not by CSS selector or test id.
- Do not mock the thing under test. API tests hit a real database; only the notifier is mocked.
- Each test must fail if the behaviour it names is removed.

**CI:** tests 1 to 15, lint, typecheck and build on every push and pull request; tests 16 to 18 on pull requests to `main` and on `main`. `main` is protected: no merge without green checks. Do not chase a coverage number.

## 9. Deployment shape

- Four Railway services: `postgres`; `api` from `apps/api/Dockerfile`, no public domain, port 3001; `web` from `apps/web/Dockerfile`, public HTTPS domain, port 3000; `reseed`, a cron service from `apps/api/Dockerfile` with no domain, start command `node prisma/seed.ts`.
- Dockerfiles are multi-stage on `node:26-slim`, built from the workspace root so pnpm resolves `@stridecheck/shared`; the install must run the approved scripts so `prisma generate` produces the client (it is not in git). The `api` container runs `prisma migrate deploy` and then `node src/index.ts`. Next.js uses `output: "standalone"`.
- Variables. `api`: `DATABASE_URL` (the Postgres private URL with `?sslmode=require&uselibpqcompat=true` appended), `JWT_SECRET`, `SNS_TOPIC_ARN`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `NODE_ENV=production`, `PORT=3001`, `TRUST_PROXY_HOPS=2`. `web`: `API_INTERNAL_URL`, `NODE_ENV=production`, `PORT=3000`. `reseed`: `DATABASE_URL` (as for `api`), `NODE_ENV=production`, `SEED_FORCE=1`.
- `api`, `web` and `reseed` deploy from `main` only after the GitHub checks pass. There is no deploy job in GitHub Actions.
- The `reseed` service reseeds the production database every night at 04:00 UTC (`0 4 * * *`), so the demo's dates stay current. Each run wipes visitors' check-ins and the audit log. It can also be reseeded by hand with `SEED_FORCE=1`.

## 10. Documentation deliverables

- `README.md`: what it is and is not; live URL and demo credentials; screenshots; an architecture diagram and an ER diagram in Mermaid; link to `/docs`; FHIR; security; testing with the CI badge; accessibility; clinical safety notes linking the hazard log; AI use linking `docs/ai-use.md`; run locally; deploy; next steps (§12).
- `docs/adr/001-prisma.md`, `docs/adr/002-railway-deployment.md`, `docs/adr/003-fhir-shaped-export.md`: context, decision, consequences; half a page each.
- `docs/hazard-log.md` (§11), `docs/accessibility.md`, `docs/fhir-validation.md`, `docs/ai-use.md`.

## 11. Hazard log content

`docs/hazard-log.md` opens with: "Illustrative hazard log written to show awareness of DCB0129. This is not a clinical safety case and no Clinical Safety Officer has reviewed it. The application is a demo on synthetic data and is not for clinical use."

| ID | Hazard | Possible harm | Mitigation in this build | What a real product would add |
|---|---|---|---|---|
| H1 | Clinician does not see a severe score | Deterioration missed | Alert row, sorted list, notification email | Escalation policy, on-call, SLA |
| H2 | Clinician sees the wrong patient's data | Wrong decision | Row-level authorisation with tests; `patientRef` on every screen | Identity assurance, NHS number validation |
| H3 | Alert threshold misconfigured | Missed or excessive alerts | Rules stored as data, unit tested | Clinical sign-off of thresholds, versioning, change control |
| H4 | Patient treats the app as an emergency channel | Delayed urgent care | Banner on every patient page | Clinical content review, patient information |
| H5 | Response lost after submit | Gap in record, false reassurance | Transactional write; confirmation only after 201; error message on failure | Offline queue, delivery receipts |
| H6 | Unauthorised access | Confidentiality breach | Auth, rate limiting, audit log, secrets handling | Penetration test, DSPT, access reviews |

Followed by a paragraph naming what would apply to a real version: DTAC (clinical safety, data protection, technical security, interoperability, usability and accessibility); DCB0129 with a named Clinical Safety Officer, hazard log and safety case; the Data Security and Protection Toolkit; UK GDPR with a DPIA; possible medical device classification if the software influenced treatment decisions, which this demo does not claim.

## 12. Deferred (README "next steps" only; do not build)

Pathway as a lookup chosen at enrolment; questionnaires, thresholds and exercise plans per pathway with clinical sign-off; a care-team table (many clinicians to many patients); clinician enrolment of patients; refresh tokens and password reset; versioned alert rules; audit log indexes by entity and actor; the patient's timezone stored per patient; coded exercise values (`valueCoding`) from a defined value set; one shared load balancer and infrastructure as code on AWS (ECS, RDS, Secrets Manager).
