import { describe, expect, it } from "vitest";
import { toFhirQuestionnaire, toFhirQuestionnaireResponse } from "./fhir.ts";
import type { ResponseForFhir } from "./fhir.ts";
import { DAILY_REHAB_CHECKIN } from "./questionnaire.ts";

// SPEC §8 test 4: FHIR mapping produces the expected resourceType, linkIds and
// values; snapshot.

const BASE = "https://stridecheck.example.test/api/v1";
const CANONICAL = `${BASE}/fhir/Questionnaire/daily-rehab-checkin`;

const response: ResponseForFhir = {
  patientProfileId: "00000000-0000-4000-8000-000000000001",
  submittedAt: new Date("2026-11-18T09:30:00.000Z"),
  answers: { pain: 4, fatigue: 6, mobility: 3, exercises: ["heel-slides", "quad-sets"] },
};

describe("toFhirQuestionnaire", () => {
  it("maps the questionnaire with its canonical url, version and one item per question", () => {
    const resource = toFhirQuestionnaire(DAILY_REHAB_CHECKIN, BASE);

    expect(resource.resourceType).toBe("Questionnaire");
    expect(resource.url).toBe(CANONICAL);
    expect(resource.version).toBe("1");
    expect(resource.status).toBe("active");
    expect(resource.item.map(({ linkId, type }) => [linkId, type])).toEqual([
      ["pain", "integer"],
      ["fatigue", "integer"],
      ["mobility", "integer"],
      ["exercises", "string"],
    ]);
    expect(resource.item.find((item) => item.linkId === "exercises")?.repeats).toBe(true);
    expect(resource).toMatchInlineSnapshot(`
      {
        "item": [
          {
            "linkId": "pain",
            "text": "How much pain have you had today?",
            "type": "integer",
          },
          {
            "linkId": "fatigue",
            "text": "How tired have you felt today?",
            "type": "integer",
          },
          {
            "linkId": "mobility",
            "text": "How difficult has it been to move around today?",
            "type": "integer",
          },
          {
            "linkId": "exercises",
            "repeats": true,
            "text": "Which exercises did you complete?",
            "type": "string",
          },
        ],
        "name": "DailyRehabCheckin",
        "resourceType": "Questionnaire",
        "status": "active",
        "title": "Daily rehabilitation check-in",
        "url": "https://stridecheck.example.test/api/v1/fhir/Questionnaire/daily-rehab-checkin",
        "version": "1",
      }
    `);
  });
});

describe("toFhirQuestionnaireResponse", () => {
  it("maps a check-in: completed, pointing at the questionnaire version, one item per linkId", () => {
    const resource = toFhirQuestionnaireResponse(response, DAILY_REHAB_CHECKIN, BASE);

    expect(resource.resourceType).toBe("QuestionnaireResponse");
    expect(resource.status).toBe("completed");
    expect(resource.questionnaire).toBe(`${CANONICAL}|1`);
    expect(resource.subject).toEqual({ reference: "Patient/00000000-0000-4000-8000-000000000001" });
    expect(resource.authored).toBe("2026-11-18T09:30:00.000Z");
    expect(resource.item).toEqual([
      { linkId: "pain", answer: [{ valueInteger: 4 }] },
      { linkId: "fatigue", answer: [{ valueInteger: 6 }] },
      { linkId: "mobility", answer: [{ valueInteger: 3 }] },
      { linkId: "exercises", answer: [{ valueString: "heel-slides" }, { valueString: "quad-sets" }] },
    ]);
    expect(resource).toMatchInlineSnapshot(`
      {
        "authored": "2026-11-18T09:30:00.000Z",
        "item": [
          {
            "answer": [
              {
                "valueInteger": 4,
              },
            ],
            "linkId": "pain",
          },
          {
            "answer": [
              {
                "valueInteger": 6,
              },
            ],
            "linkId": "fatigue",
          },
          {
            "answer": [
              {
                "valueInteger": 3,
              },
            ],
            "linkId": "mobility",
          },
          {
            "answer": [
              {
                "valueString": "heel-slides",
              },
              {
                "valueString": "quad-sets",
              },
            ],
            "linkId": "exercises",
          },
        ],
        "questionnaire": "https://stridecheck.example.test/api/v1/fhir/Questionnaire/daily-rehab-checkin|1",
        "resourceType": "QuestionnaireResponse",
        "status": "completed",
        "subject": {
          "reference": "Patient/00000000-0000-4000-8000-000000000001",
        },
      }
    `);
  });

  it("leaves out the exercises item when no exercises were completed", () => {
    const resource = toFhirQuestionnaireResponse(
      { ...response, answers: { ...response.answers, exercises: [] } },
      DAILY_REHAB_CHECKIN,
      BASE,
    );

    expect(resource.item.map((item) => item.linkId)).toEqual(["pain", "fatigue", "mobility"]);
  });

  it("refuses a response with a missing scale answer, naming the linkId but not the values", () => {
    const withoutPain = { fatigue: 6, mobility: 3, exercises: ["heel-slides"] };

    expect(() =>
      toFhirQuestionnaireResponse({ ...response, answers: withoutPain }, DAILY_REHAB_CHECKIN, BASE),
    ).toThrow('Response has no whole-number answer for "pain"');
  });
});
