# ADR-003: Export check-ins as FHIR R4, converted on request

Status: Accepted, 2026-11-19

## Context

StrideCheck keeps questionnaires and check-ins in its own tables (SPEC §3): answers are JSON keyed by `linkId`, scored and checked against the alert rules in one transaction. NHS interoperability is built on FHIR R4, so a clinician must be able to read any check-in as a `QuestionnaireResponse` (SPEC §1, §5). Nothing consumes the export yet; it shows the model maps cleanly.

## Alternatives

A FHIR server as the main store (HAPI FHIR JPA, or a managed cloud FHIR service) was not used: it adds a second database and its own access control, and scoring, rules and the concern sort would have to run through FHIR search instead of plain queries. Storing FHIR JSON beside each row was not used either: two copies of every answer could drift apart, and a mapping fix would mean rewriting stored resources.

## Decision

**Convert on request; store nothing as FHIR.** Two pure functions in `packages/shared/src/fhir.ts` map a questionnaire row to a `Questionnaire` and a check-in to a `QuestionnaireResponse`. Two read-only, clinician-only endpoints use them: `GET /api/v1/fhir/Questionnaire/:code` (the highest active version) and `GET /api/v1/fhir/QuestionnaireResponse/:responseId` (403 unless the patient is assigned to the caller). Both send `application/fhir+json`; errors keep the API's own shape.

**Mapping:**
- The canonical url is `<FHIR_BASE_URL>/fhir/Questionnaire/<code>`. A response points at the exact version answered (`<url>|<version>`), not the active one.
- Scales are `integer` items answered with `valueInteger`. Exercises are a repeating `string` item with one `valueString` per completed exercise id, left out when none were done. FHIR `choice` would need coded answers, which are deferred (SPEC §12).
- `subject` is `Patient/<PatientProfile.id>`: an id, never a name.

**Validation.** `scripts/fhir-roundtrip.ts`, run by hand, stores a bare Patient and our Questionnaire on the public HAPI FHIR R4 test server, then validates, stores and reads back a synthetic response. It passed with one warning: no narrative (dom-6). Results are in `docs/fhir-validation.md`.

## Consequences

- The schema is unchanged, and the export can change without a migration.
- The resources claim no profile (not UK Core) and carry no `id`, narrative, total score or alerts. No `Patient` resource exists behind `subject`, and the 0 to 10 ranges are not stated in the `Questionnaire`.
- The canonical url opens only for a signed-in clinician; other servers cannot resolve it.
- `FHIR_BASE_URL` must be set in production, or the API does not start.
- FHIR reads write no audit row (a backlog "Later" item).
- No CI step checks the mapping with a FHIR validator; rerun the script after any mapping change.
- A real product would add UK Core profiles, coded exercise answers, a `Patient` resource, `OperationOutcome` errors, a `CapabilityStatement` and `AuditEvent` records.
