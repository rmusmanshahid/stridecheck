// The daily check-in questionnaire: its definition and the shape of an answer.
//
// Two places in the database use these shapes (SPEC §3):
// - `Questionnaire.items` stores the definition: one entry per question.
// - `Response.answers` stores one patient's answers, keyed by each question's `linkId`:
//     { "pain": 4, "fatigue": 6, "mobility": 3, "exercises": ["heel-slides", "quad-sets"] }

/**
 * A question answered with a whole number on a scale, e.g. pain from 0 to 10.
 * `min` and `max` are inclusive. On every scale in this app, higher is worse.
 */
export type IntegerItem = {
  linkId: string;
  text: string;
  type: "integer";
  min: number;
  max: number;
};

/**
 * A question answered by ticking any number of options.
 * The options are not stored here: they are the exercises in the patient's own
 * `ExercisePlan`, so each patient sees their own list. The answer is an array of
 * exercise ids.
 */
export type ChoiceMultipleItem = {
  linkId: string;
  text: string;
  type: "choice-multiple";
};

/** One question in a questionnaire definition. */
export type QuestionnaireItem = IntegerItem | ChoiceMultipleItem;

/**
 * A questionnaire definition, as stored in a `Questionnaire` row.
 * `code` + `version` is unique, and every response points at the exact row it
 * was answered against (`Response.questionnaireId`).
 */
export type Questionnaire = {
  code: string;
  version: number;
  title: string;
  items: readonly QuestionnaireItem[];
};

/**
 * One patient's answers, keyed by `linkId`: a number for each scale, an array of
 * exercise ids for `exercises`.
 * @example { pain: 4, fatigue: 6, mobility: 3, exercises: ["heel-slides"] }
 */
export type ResponseAnswers = Readonly<Record<string, number | readonly string[]>>;

/**
 * The three scales. They are the only answers that count: `totalScore` adds them
 * up and the SEVERE_ITEM rule checks each of them. `exercises` counts for neither.
 */
export const SCALE_LINK_IDS = ["pain", "fatigue", "mobility"] as const;
export type ScaleLinkId = (typeof SCALE_LINK_IDS)[number];

/**
 * Version 1 of the daily check-in, in the project's own wording (SPEC §3).
 * The seed writes it to the `Questionnaire` table; the API validates answers
 * against the active version. Because stored responses point at this version,
 * changing a question means adding version 2, not editing this one.
 */
export const DAILY_REHAB_CHECKIN = {
  code: "daily-rehab-checkin",
  version: 1,
  title: "Daily rehabilitation check-in",
  items: [
    // 0 = no pain, 10 = worst imaginable
    { linkId: "pain", text: "How much pain have you had today?", type: "integer", min: 0, max: 10 },
    // 0 to 10, higher is more tired (SPEC §3 gives no end labels; decided in S2.5)
    { linkId: "fatigue", text: "How tired have you felt today?", type: "integer", min: 0, max: 10 },
    // 0 = no difficulty, 10 = could not move
    {
      linkId: "mobility",
      text: "How difficult has it been to move around today?",
      type: "integer",
      min: 0,
      max: 10,
    },
    { linkId: "exercises", text: "Which exercises did you complete?", type: "choice-multiple" },
  ],
} as const satisfies Questionnaire;
