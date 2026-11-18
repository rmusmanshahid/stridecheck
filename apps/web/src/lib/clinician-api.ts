"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./api";
import type { CheckIn, PlanItem } from "./patient-api";

// The clinician's data, from /clinicians/me/patients, /patients/:id and
// /alerts/:id/acknowledge (SPEC §4). Records are fetched only when their page
// is opened: nothing here prefetches.

export type Trend = "up" | "down" | "flat";
export type RuleCode = "SEVERE_ITEM" | "WORSENING";

export type PatientListRow = {
  id: string;
  patientRef: string;
  name: string;
  pathway: string;
  lastCheckInAt: string | null;
  latestTotal: number | null;
  trend: Trend | null;
  openAlerts: number;
  daysSinceCheckIn: number | null;
};

export type PatientRecord = {
  id: string;
  patientRef: string;
  name: string;
  pathway: string;
  startedAt: string;
  exercisePlan: PlanItem[];
};

export type PatientAlert = {
  id: string;
  ruleCode: RuleCode;
  status: "OPEN" | "ACKNOWLEDGED";
  createdAt: string;
  responseId: string;
  checkInDate: string;
  totalScore: number;
  acknowledgedAt: string | null;
};

export const CLINICIAN_KEYS = {
  patients: ["clinician", "patients"] as const,
  patient: (id: string) => ["clinician", "patient", id] as const,
  responses: (id: string, from: string | null) => ["clinician", "patient", id, "responses", { from }] as const,
  openAlerts: (id: string) => ["clinician", "patient", id, "alerts", "OPEN"] as const,
};

export function useMyPatients() {
  return useQuery({
    queryKey: CLINICIAN_KEYS.patients,
    queryFn: () => apiFetch<PatientListRow[]>("/api/v1/clinicians/me/patients"),
  });
}

// Every GET /patients/:id writes a PATIENT_VIEWED audit row, so the record is
// fetched once per visit to its page and never refetched in the background.
export function usePatientRecord(id: string) {
  return useQuery({
    queryKey: CLINICIAN_KEYS.patient(id),
    queryFn: () => apiFetch<PatientRecord>(`/api/v1/patients/${encodeURIComponent(id)}`),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

// The patient's check-ins, newest first; from "YYYY-MM-DD" if given, otherwise all.
export function usePatientResponses(id: string, from?: string) {
  const path = `/api/v1/patients/${encodeURIComponent(id)}/responses` as const;
  return useQuery({
    queryKey: CLINICIAN_KEYS.responses(id, from ?? null),
    queryFn: () => apiFetch<CheckIn[]>(from ? `${path}?from=${from}` : path),
  });
}

export function useOpenAlerts(id: string) {
  return useQuery({
    queryKey: CLINICIAN_KEYS.openAlerts(id),
    queryFn: () => apiFetch<PatientAlert[]>(`/api/v1/patients/${encodeURIComponent(id)}/alerts?status=OPEN`),
  });
}

// On success the alert leaves the open list at once, and the patient list is
// refreshed so its alert count drops. A 409 (already acknowledged) refreshes
// the open list too, which removes the row.
export function useAcknowledgeAlert(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) =>
      apiFetch<PatientAlert>(`/api/v1/alerts/${encodeURIComponent(alertId)}/acknowledge`, { method: "POST" }),
    onSuccess: (acknowledged) => {
      queryClient.setQueryData<PatientAlert[]>(CLINICIAN_KEYS.openAlerts(patientId), (alerts) =>
        alerts?.filter((alert) => alert.id !== acknowledged.id),
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: CLINICIAN_KEYS.openAlerts(patientId) });
      void queryClient.invalidateQueries({ queryKey: CLINICIAN_KEYS.patients });
    },
  });
}
