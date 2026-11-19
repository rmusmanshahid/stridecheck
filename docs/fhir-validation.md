# FHIR validation

One synthetic `QuestionnaireResponse`, made by the mapping in `packages/shared/src/fhir.ts`, sent through the
public HAPI FHIR R4 test server in the order SPEC §5 sets. Two steps run first, so the server can check it: A
creates a bare synthetic Patient for `subject` to point at, and B stores our mapped Questionnaire, so
`$validate` checks the answers against its items. Written by `scripts/fhir-roundtrip.ts`, which is run by hand
(`node scripts/fhir-roundtrip.ts`) and never in CI. Synthetic data only.

- Run: 2026-11-19T16:09:57.946Z
- Server: https://hapi.fhir.org/baseR4
- Canonical base: `https://stridecheck.example.test/roundtrip/c6a33b96-5c84-4e0f-b218-c8aa47ee70fc/api/v1`, a placeholder with this run's id
- Result: all steps passed.

## Resources sent

### Patient (step A)

```json
{
  "resourceType": "Patient"
}
```

### Questionnaire (step B)

```json
{
  "resourceType": "Questionnaire",
  "url": "https://stridecheck.example.test/roundtrip/c6a33b96-5c84-4e0f-b218-c8aa47ee70fc/api/v1/fhir/Questionnaire/daily-rehab-checkin",
  "version": "1",
  "name": "DailyRehabCheckin",
  "title": "Daily rehabilitation check-in",
  "status": "active",
  "item": [
    {
      "linkId": "pain",
      "text": "How much pain have you had today?",
      "type": "integer"
    },
    {
      "linkId": "fatigue",
      "text": "How tired have you felt today?",
      "type": "integer"
    },
    {
      "linkId": "mobility",
      "text": "How difficult has it been to move around today?",
      "type": "integer"
    },
    {
      "linkId": "exercises",
      "text": "Which exercises did you complete?",
      "type": "string",
      "repeats": true
    }
  ]
}
```

### QuestionnaireResponse (steps 1 and 2)

```json
{
  "resourceType": "QuestionnaireResponse",
  "status": "completed",
  "questionnaire": "https://stridecheck.example.test/roundtrip/c6a33b96-5c84-4e0f-b218-c8aa47ee70fc/api/v1/fhir/Questionnaire/daily-rehab-checkin|1",
  "subject": {
    "reference": "Patient/854420"
  },
  "authored": "2026-11-19T16:09:58.261Z",
  "item": [
    {
      "linkId": "pain",
      "answer": [
        {
          "valueInteger": 4
        }
      ]
    },
    {
      "linkId": "fatigue",
      "answer": [
        {
          "valueInteger": 6
        }
      ]
    },
    {
      "linkId": "mobility",
      "answer": [
        {
          "valueInteger": 3
        }
      ]
    },
    {
      "linkId": "exercises",
      "answer": [
        {
          "valueString": "heel-slides"
        },
        {
          "valueString": "quad-sets"
        }
      ]
    }
  ]
}
```

## A. Create a synthetic Patient: `POST /Patient`

HTTP 201. Created `Patient/854420`.

## B. Store the mapped Questionnaire: `POST /Questionnaire`

HTTP 201. Stored as `Questionnaire/854421`, url `https://stridecheck.example.test/roundtrip/c6a33b96-5c84-4e0f-b218-c8aa47ee70fc/api/v1/fhir/Questionnaire/daily-rehab-checkin`.

## 1. Validate: `POST /QuestionnaireResponse/$validate`

HTTP 200. 0 errors, 1 warnings, 0 information.

| Severity | Code | Location | Message |
|---|---|---|---|
| warning | processing | QuestionnaireResponse | Constraint failed: dom-6: 'A resource should have narrative for robust management' (defined in http://hl7.org/fhir/StructureDefinition/DomainResource) (Best Practice Recommendation) |

## 2. Store: `POST /QuestionnaireResponse`

HTTP 201. Stored as `QuestionnaireResponse/854422`.

## 3. Read back: `GET /QuestionnaireResponse/{id}` and compare items

HTTP 200. 4 of 4 items match.

| linkId | Sent | Returned | Same |
|---|---|---|---|
| pain | 4 | 4 | yes |
| fatigue | 6 | 6 | yes |
| mobility | 3 | 3 | yes |
| exercises | heel-slides, quad-sets | heel-slides, quad-sets | yes |
