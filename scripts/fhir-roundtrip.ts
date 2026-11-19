// FHIR round trip (SPEC §5): validate, store and read back one synthetic
// QuestionnaireResponse on the public HAPI FHIR R4 test server, then write
// the results to docs/fhir-validation.md.
//
// Run by hand from the repo root: node scripts/fhir-roundtrip.ts
// Never in CI. Synthetic data only: anything posted to the public server can
// be read by anyone until the server purges it.
//
// Two steps come first, so HAPI can check what it validates: A creates a bare
// synthetic Patient (no name, no identifiers) for `subject` to point at, and B
// stores our mapped Questionnaire, so $validate checks the answers against its
// items. Then the three SPEC steps run. The script stops at the first step that
// fails; any `error` or `fatal` issue from $validate counts as a failure. The
// document is rewritten on every run, including a run that stops; a stop sets a
// non-zero exit code.

import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import {
  DAILY_REHAB_CHECKIN,
  toFhirQuestionnaire,
  toFhirQuestionnaireResponse,
} from "../packages/shared/src/index.ts";
import type { FhirQuestionnaireResponse } from "../packages/shared/src/index.ts";

const HAPI = "https://hapi.fhir.org/baseR4";
// A placeholder base, so nothing about the deployment goes to a public server.
// The run id keeps each run's canonical url unique on the shared server.
const RUN_ID = randomUUID();
const CANONICAL_BASE = `https://stridecheck.example.test/roundtrip/${RUN_ID}/api/v1`;
const OUTPUT = new URL("../docs/fhir-validation.md", import.meta.url);
const FHIR_JSON = "application/fhir+json";
const TIMEOUT_MS = 30_000;

const patient = { resourceType: "Patient" };
const questionnaire = toFhirQuestionnaire(DAILY_REHAB_CHECKIN, CANONICAL_BASE);
// One synthetic check-in, built once step A has the Patient's id.
const ANSWERS = { pain: 4, fatigue: 6, mobility: 3, exercises: ["heel-slides", "quad-sets"] };
let sent: FhirQuestionnaireResponse | undefined;

type Json = Record<string, unknown>;
type Issue = { severity?: string; code?: string; diagnostics?: string; expression?: string[]; location?: string[] };
type Reply = { status: number; json: Json | undefined; location: string | null };

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<Reply> {
  const res = await fetch(`${HAPI}${path}`, {
    method,
    headers: body === undefined ? { Accept: FHIR_JSON } : { Accept: FHIR_JSON, "Content-Type": FHIR_JSON },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.status, json: isObject(json) ? json : undefined, location: res.headers.get("location") };
}

// The id the server gave a created resource: from the body, or else from the
// Location header (".../<type>/<id>/_history/1").
function createdId(reply: Reply, resourceType: string): string | undefined {
  if (reply.status !== 201) return undefined;
  if (reply.json?.["resourceType"] === resourceType && typeof reply.json["id"] === "string") return reply.json["id"];
  return reply.location?.match(new RegExp(`/${resourceType}/([^/]+)`))?.[1];
}

function issuesOf(json: Json | undefined): Issue[] {
  return json?.["resourceType"] === "OperationOutcome" && Array.isArray(json["issue"]) ? (json["issue"] as Issue[]) : [];
}

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

function issueTable(issues: Issue[]): string[] {
  if (issues.length === 0) return ["No issues returned."];
  return [
    "| Severity | Code | Location | Message |",
    "|---|---|---|---|",
    ...issues.map(
      (issue) =>
        `| ${issue.severity ?? ""} | ${issue.code ?? ""} | ${cell((issue.expression ?? issue.location ?? []).join(", "))} | ${cell(issue.diagnostics ?? "")} |`,
    ),
  ];
}

// The same JSON with object keys sorted, so a server that reorders keys still compares equal.
function canonical(value: unknown): string {
  const sortKeys = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sortKeys)
      : isObject(v)
        ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, sortKeys(v[key])]))
        : v;
  return JSON.stringify(sortKeys(value));
}

function answersText(item: unknown): string {
  if (!isObject(item) || !Array.isArray(item["answer"])) return "—";
  return item["answer"]
    .map((answer: unknown) =>
      isObject(answer) ? String(answer["valueInteger"] ?? answer["valueString"] ?? JSON.stringify(answer)) : "?",
    )
    .join(", ");
}

// --- The steps ------------------------------------------------------------

const STEP_TITLES = [
  "A. Create a synthetic Patient: `POST /Patient`",
  "B. Store the mapped Questionnaire: `POST /Questionnaire`",
  "1. Validate: `POST /QuestionnaireResponse/$validate`",
  "2. Store: `POST /QuestionnaireResponse`",
  "3. Read back: `GET /QuestionnaireResponse/{id}` and compare items",
];
const stepLines: string[][] = [];
let stop: string | undefined;

async function roundTrip(): Promise<void> {
  // A. A bare Patient for `subject` to point at: no name, no identifiers.
  const createdPatient = await call("POST", "/Patient", patient);
  const patientId = createdId(createdPatient, "Patient");
  if (!patientId) {
    stepLines.push([`HTTP ${createdPatient.status}. Not created.`, "", ...issueTable(issuesOf(createdPatient.json))]);
    return void (stop = "Step A did not create the Patient.");
  }
  stepLines.push([`HTTP ${createdPatient.status}. Created \`Patient/${patientId}\`.`]);

  // B. Our Questionnaire, so $validate can check the answers against its items.
  const storedQuestionnaire = await call("POST", "/Questionnaire", questionnaire);
  const questionnaireId = createdId(storedQuestionnaire, "Questionnaire");
  if (!questionnaireId) {
    stepLines.push([`HTTP ${storedQuestionnaire.status}. Not stored.`, "", ...issueTable(issuesOf(storedQuestionnaire.json))]);
    return void (stop = "Step B did not store the Questionnaire.");
  }
  stepLines.push([`HTTP ${storedQuestionnaire.status}. Stored as \`Questionnaire/${questionnaireId}\`, url \`${questionnaire.url}\`.`]);

  // The check-in, exactly as the mapper produces it, for the Patient from step A.
  const response = toFhirQuestionnaireResponse(
    { patientProfileId: patientId, submittedAt: new Date(), answers: ANSWERS },
    DAILY_REHAB_CHECKIN,
    CANONICAL_BASE,
  );
  sent = response;

  // 1. Validate. Errors stop the run; warnings and information are recorded.
  const validation = await call("POST", "/QuestionnaireResponse/$validate", response);
  const issues = issuesOf(validation.json);
  const count = (...severities: string[]) => issues.filter((issue) => severities.includes(issue.severity ?? "")).length;
  const errors = count("error", "fatal");
  stepLines.push([
    `HTTP ${validation.status}. ${errors} errors, ${count("warning")} warnings, ${count("information")} information.`,
    "",
    ...issueTable(issues),
  ]);
  if (issues.length === 0) return void (stop = "Step 1 returned no OperationOutcome.");
  if (errors > 0) return void (stop = `Step 1 reported ${errors} error(s); the response was not stored.`);

  // 2. Store, and keep the id the server assigns.
  const stored = await call("POST", "/QuestionnaireResponse", response);
  const id = createdId(stored, "QuestionnaireResponse");
  if (!id) {
    stepLines.push([`HTTP ${stored.status}. Not stored.`, "", ...issueTable(issuesOf(stored.json))]);
    return void (stop = "Step 2 did not store the response.");
  }
  stepLines.push([`HTTP ${stored.status}. Stored as \`QuestionnaireResponse/${id}\`.`]);

  // 3. Read it back and compare the items with what was sent.
  const read = await call("GET", `/QuestionnaireResponse/${encodeURIComponent(id)}`);
  if (read.status !== 200 || read.json?.["resourceType"] !== "QuestionnaireResponse") {
    stepLines.push([`HTTP ${read.status}. Not read back.`, "", ...issueTable(issuesOf(read.json))]);
    return void (stop = "Step 3 could not read the response back.");
  }
  const returned: unknown[] = Array.isArray(read.json["item"]) ? read.json["item"] : [];
  const linkIdOf = (item: unknown) => (isObject(item) ? item["linkId"] : undefined);
  const rows = response.item.map((item) => {
    const back = returned.find((candidate) => linkIdOf(candidate) === item.linkId);
    return { linkId: item.linkId, sent: answersText(item), back: answersText(back), same: canonical(item) === canonical(back) };
  });
  const extra = returned.filter((item) => !response.item.some((s) => s.linkId === linkIdOf(item)));
  const matching = rows.filter((row) => row.same).length;
  stepLines.push([
    `HTTP ${read.status}. ${matching} of ${response.item.length} items match${extra.length ? `; ${extra.length} item(s) came back that were not sent` : ""}.`,
    "",
    "| linkId | Sent | Returned | Same |",
    "|---|---|---|---|",
    ...rows.map((row) => `| ${row.linkId} | ${row.sent} | ${row.back} | ${row.same ? "yes" : "**no**"} |`),
    ...extra.map((item) => `| ${String(linkIdOf(item))} | — | ${answersText(item)} | **no** |`),
  ]);
  if (matching !== response.item.length || extra.length > 0) stop = "Step 3: the items read back differ from those sent.";
}

const stepLabel = (index: number) => STEP_TITLES[index]?.split(":")[0] ?? `Step ${index + 1}`;
const jsonBlock = (title: string, value: unknown) => ["", `### ${title}`, "", "```json", JSON.stringify(value, null, 2), "```"];

const ranAt = new Date().toISOString();
try {
  await roundTrip();
} catch (error) {
  const cause = error instanceof Error ? error.message : String(error);
  stop = `${stepLabel(stepLines.length)} failed before the server answered.`;
  stepLines.push([`Request failed: ${cell(cause)}`]);
}

const document = [
  "# FHIR validation",
  "",
  "One synthetic `QuestionnaireResponse`, made by the mapping in `packages/shared/src/fhir.ts`, sent through the",
  "public HAPI FHIR R4 test server in the order SPEC §5 sets. Two steps run first, so the server can check it: A",
  "creates a bare synthetic Patient for `subject` to point at, and B stores our mapped Questionnaire, so",
  "`$validate` checks the answers against its items. Written by `scripts/fhir-roundtrip.ts`, which is run by hand",
  "(`node scripts/fhir-roundtrip.ts`) and never in CI. Synthetic data only.",
  "",
  `- Run: ${ranAt}`,
  `- Server: ${HAPI}`,
  `- Canonical base: \`${CANONICAL_BASE}\`, a placeholder with this run's id`,
  `- Result: ${stop ? `stopped. ${stop}` : "all steps passed."}`,
  "",
  "## Resources sent",
  ...jsonBlock("Patient (step A)", patient),
  ...jsonBlock("Questionnaire (step B)", questionnaire),
  ...(sent ? jsonBlock("QuestionnaireResponse (steps 1 and 2)", sent) : ["", "### QuestionnaireResponse", "", "Not built: step A did not finish."]),
  ...STEP_TITLES.flatMap((title, index) => ["", `## ${title}`, "", ...(stepLines[index] ?? ["Not run."])]),
  "",
].join("\n");

writeFileSync(OUTPUT, document);
STEP_TITLES.forEach((title, index) => console.log(`${title.replace(/`/g, "")}: ${stepLines[index]?.[0] ?? "not run"}`));
console.log(stop ? `Stopped. ${stop}` : "All steps passed.");
console.log(`Wrote ${OUTPUT.pathname}`);
if (stop) process.exitCode = 1;
