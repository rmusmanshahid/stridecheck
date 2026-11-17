"use client";

import { DAILY_REHAB_CHECKIN, type QuestionnaireItem } from "@stridecheck/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./api";

// The patient's own data, from the /patients/me routes (SPEC §4). Patients
// never see alerts: no route here returns any.

export type Questionnaire = { code: string; version: number; title: string; items: QuestionnaireItem[] };
export type PlanItem = { id: string; name: string; targetPerDay: number };
export type PatientProfile = {
  patientRef: string;
  displayName: string;
  pathway: string;
  startedAt: string;
  exercisePlan: PlanItem[];
};
export type CheckInAnswers = { pain: number; fatigue: number; mobility: number; exercises: string[] };
export type CheckIn = {
  id: string;
  submittedAt: string;
  checkInDate: string; // "YYYY-MM-DD", the London date
  totalScore: number;
  answers: CheckInAnswers;
};

export const PATIENT_KEYS = {
  questionnaire: ["questionnaire", DAILY_REHAB_CHECKIN.code] as const,
  profile: ["patient", "me"] as const,
  responses: ["patient", "responses"] as const,
};

export function useQuestionnaire() {
  return useQuery({
    queryKey: PATIENT_KEYS.questionnaire,
    queryFn: () => apiFetch<Questionnaire>(`/api/v1/questionnaires/${DAILY_REHAB_CHECKIN.code}`),
  });
}

export function useMyProfile() {
  return useQuery({ queryKey: PATIENT_KEYS.profile, queryFn: () => apiFetch<PatientProfile>("/api/v1/patients/me") });
}

// Own check-ins, newest first; from "YYYY-MM-DD" if given, otherwise all.
export function useMyResponses(from?: string) {
  return useQuery({
    queryKey: [...PATIENT_KEYS.responses, { from: from ?? null }],
    queryFn: () =>
      apiFetch<CheckIn[]>(from ? `/api/v1/patients/me/responses?from=${from}` : "/api/v1/patients/me/responses"),
  });
}

// Sends the answers only, never a total: the API computes it. A saved
// check-in refreshes every list of responses (the chart and the history).
export function useSubmitCheckIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answers: CheckInAnswers) =>
      apiFetch<CheckIn>("/api/v1/patients/me/responses", { method: "POST", body: answers }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: PATIENT_KEYS.responses }),
  });
}
