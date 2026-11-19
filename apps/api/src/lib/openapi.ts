import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { alertBody, alertParams } from "../schemas/alerts.ts";
import { loginBody, sessionUser } from "../schemas/auth.ts";
import { patientListRow } from "../schemas/clinicians.ts";
import { errorBody, healthBody } from "../schemas/common.ts";
import { fhirQuestionnaire, fhirQuestionnaireResponse, fhirResponseParams } from "../schemas/fhir.ts";
import {
  alertsQuery,
  checkInBodyV1,
  checkInRow,
  ownProfile,
  patientParams,
  patientRecord,
  responsesQuery,
} from "../schemas/patients.ts";
import { questionnaireBody, questionnaireParams } from "../schemas/questionnaires.ts";

// The OpenAPI document (SPEC §4), built from the same zod schemas the routes
// validate with (src/schemas). Only routes that exist are listed.
// test/openapi.test.ts checks every mounted route is
// documented and that real responses match their documented schemas.

const json = <T extends z.ZodType>(schema: T) => ({ content: { "application/json": { schema } } });
const ok = <T extends z.ZodType>(description: string, schema: T) => ({ description, ...json(schema) });
const error = (description: string) => ({ description, ...json(errorBody) });

const signedIn = [{ sessionCookie: [] }];
const NOT_SIGNED_IN = error("Not signed in");
const WRONG_ROLE_OR_UNASSIGNED = error("Wrong role, or a patient or alert not assigned to the caller (also for an id that does not exist)");
const INVALID = error("Validation failed; `details` names each field");

function buildRegistry(): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();
  registry.registerComponent("securitySchemes", "sessionCookie", {
    type: "apiKey",
    in: "cookie",
    name: "sc_session",
    description: "Set by POST /api/v1/auth/login; httpOnly, Secure, SameSite=Lax, 60 minutes.",
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/health",
    summary: "Health check, including the database",
    responses: { 200: ok("Healthy", healthBody), 503: ok("Database unreachable", healthBody) },
  });

  registry.registerPath({
    method: "post",
    path: "/api/v1/auth/login",
    summary: "Sign in; sets the session cookie",
    request: { body: json(loginBody) },
    responses: {
      200: ok("Signed in", sessionUser),
      400: INVALID,
      401: error("Invalid email or password (the same message for both)"),
      429: error("Too many failed attempts from this address"),
    },
  });
  registry.registerPath({
    method: "post",
    path: "/api/v1/auth/logout",
    summary: "Sign out; clears the session cookie",
    responses: { 204: { description: "Signed out" } },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/auth/me",
    summary: "The signed-in user",
    security: signedIn,
    responses: { 200: ok("The signed-in user", sessionUser), 401: NOT_SIGNED_IN },
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/questionnaires/{code}",
    summary: "The active version of a questionnaire, with its items",
    security: signedIn,
    request: { params: questionnaireParams },
    responses: {
      200: ok("The questionnaire", questionnaireBody),
      400: INVALID,
      401: NOT_SIGNED_IN,
      404: error("No active questionnaire with this code"),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/patients/me",
    summary: "Patient: own profile, pathway and exercise plan",
    security: signedIn,
    responses: { 200: ok("The profile", ownProfile), 401: NOT_SIGNED_IN, 403: WRONG_ROLE_OR_UNASSIGNED },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/patients/me/responses",
    summary: "Patient: own check-ins, newest first",
    security: signedIn,
    request: { query: responsesQuery },
    responses: {
      200: ok("Check-ins", z.array(checkInRow)),
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
    },
  });
  registry.registerPath({
    method: "post",
    path: "/api/v1/patients/me/responses",
    summary: "Patient: today's check-in",
    description:
      "Validated against the active questionnaire and the patient's own plan; the total is computed by the API. " +
      "Alert rules run in the same transaction; patients never see alerts.",
    security: signedIn,
    request: { body: json(checkInBodyV1) },
    responses: {
      201: ok("Saved", checkInRow),
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
      409: error("Already checked in today (London date)"),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/clinicians/me/patients",
    summary: "Clinician: assigned patients, sorted by concern",
    security: signedIn,
    responses: {
      200: ok("Patients, most concerning first", z.array(patientListRow)),
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
    },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/patients/{id}",
    summary: "Clinician: one assigned patient's record (audited as PATIENT_VIEWED)",
    security: signedIn,
    request: { params: patientParams },
    responses: {
      200: ok("The record", patientRecord),
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
    },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/patients/{id}/responses",
    summary: "Clinician: one assigned patient's check-ins, newest first",
    security: signedIn,
    request: { params: patientParams, query: responsesQuery },
    responses: {
      200: ok("Check-ins", z.array(checkInRow)),
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
    },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/patients/{id}/alerts",
    summary: "Clinician: one assigned patient's alerts, newest first",
    security: signedIn,
    request: { params: patientParams, query: alertsQuery },
    responses: {
      200: ok("Alerts", z.array(alertBody)),
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
    },
  });
  registry.registerPath({
    method: "post",
    path: "/api/v1/alerts/{id}/acknowledge",
    summary: "Clinician: acknowledge an open alert (audited as ALERT_ACKNOWLEDGED)",
    security: signedIn,
    request: { params: alertParams },
    responses: {
      200: ok("Acknowledged", alertBody),
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
      409: error("Already acknowledged"),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/fhir/Questionnaire/{code}",
    summary: "Clinician: the active version of a questionnaire as a FHIR R4 Questionnaire",
    security: signedIn,
    request: { params: questionnaireParams },
    responses: {
      200: { description: "The FHIR Questionnaire", content: { "application/fhir+json": { schema: fhirQuestionnaire } } },
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
      404: error("No active questionnaire with this code"),
    },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/fhir/QuestionnaireResponse/{responseId}",
    summary: "Clinician: one check-in of an assigned patient as a FHIR R4 QuestionnaireResponse",
    description: "Points at the exact questionnaire version the patient answered.",
    security: signedIn,
    request: { params: fhirResponseParams },
    responses: {
      200: {
        description: "The FHIR QuestionnaireResponse",
        content: { "application/fhir+json": { schema: fhirQuestionnaireResponse } },
      },
      400: INVALID,
      401: NOT_SIGNED_IN,
      403: WRONG_ROLE_OR_UNASSIGNED,
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/v1/openapi.json",
    summary: "This document",
    responses: { 200: { description: "The OpenAPI document", content: { "application/json": { schema: z.object({}) } } } },
  });
  registry.registerPath({
    method: "get",
    path: "/api/v1/docs",
    summary: "Swagger UI for this document",
    responses: { 200: { description: "An HTML page", content: { "text/html": { schema: z.string() } } } },
  });

  return registry;
}

let cached: ReturnType<OpenApiGeneratorV31["generateDocument"]> | undefined;

export function openApiDocument() {
  cached ??= new OpenApiGeneratorV31(buildRegistry().definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "StrideCheck API",
      version: "1.0.0",
      description: "Demo of a rehabilitation check-in pathway. Synthetic data only; not for clinical use.",
    },
  });
  return cached;
}
