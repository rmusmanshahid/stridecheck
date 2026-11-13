"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError, apiFetch } from "./api";

export type Role = "PATIENT" | "CLINICIAN";

// The body of GET /auth/me and of a successful POST /auth/login.
export type Me = { id: string; role: Role; displayName: string };

export const ME_KEY = ["me"] as const;

export function homeFor(role: Role): "/patient" | "/clinician" {
  return role === "CLINICIAN" ? "/clinician" : "/patient";
}

// null means "not signed in" (the API answered 401).
async function fetchMe(): Promise<Me | null> {
  try {
    return await apiFetch<Me>("/api/v1/auth/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

// Called once on load and then cached: login writes the result into the cache
// and logout clears it, so nothing needs to refetch it.
export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: Infinity, retry: false });
}
