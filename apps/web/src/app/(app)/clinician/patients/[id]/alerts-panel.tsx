"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, NetworkError } from "@/lib/api";
import { type PatientAlert, type RuleCode, useAcknowledgeAlert, useOpenAlerts } from "@/lib/clinician-api";
import { longDate } from "@/lib/dates";
import { LoadingPlaceholder } from "@/components/loading-placeholder";
import { WarningIcon } from "@/components/warning-icon";

// The patient's open alerts, each with an Acknowledge button whose accessible
// name says which alert it is. On success the row goes, the result is
// announced, and focus moves to the next Acknowledge button, or to the
// panel's heading when none is left.
//
// U5.2: on the record, each alert also shows the three scores of the check-in
// that raised it ("Pain 8, fatigue 3, mobility 3"), from the check-ins the
// record has already loaded and passes in, so a severe-score alert shows
// which score. Nothing is highlighted: the threshold is not known to the page.
// Without the scores (still loading, or not passed) the line is left out.

export const RULE_LABEL: Record<RuleCode, string> = {
  SEVERE_ITEM: "Severe score",
  WORSENING: "Worsening total",
};

export const ACKNOWLEDGE_MESSAGES = {
  already: "This alert was already acknowledged.",
  forbidden: "You cannot acknowledge this alert.",
  network: "Could not reach the server. Check your connection and try again.",
  other: "Something went wrong. Try again.",
} as const;

function failureMessage(error: unknown): string | null {
  if (error instanceof NetworkError) return ACKNOWLEDGE_MESSAGES.network;
  if (error instanceof ApiError) {
    if (error.status === 401) return null; // the session is gone: Providers sends the user to /login
    if (error.status === 409) return ACKNOWLEDGE_MESSAGES.already;
    if (error.status === 403) return ACKNOWLEDGE_MESSAGES.forbidden;
  }
  return ACKNOWLEDGE_MESSAGES.other;
}

type Scores = { pain: number; fatigue: number; mobility: number };

const describeAlert = (alert: PatientAlert) =>
  `${RULE_LABEL[alert.ruleCode].toLowerCase()} alert from ${longDate(alert.checkInDate)}`;

type Props = {
  patientId: string;
  // The scores of each check-in, by its id; on the record only.
  scoresByResponse?: ReadonlyMap<string, Scores>;
};

export function AlertsPanel({ patientId, scoresByResponse }: Props) {
  const alerts = useOpenAlerts(patientId);
  const acknowledge = useAcknowledgeAlert(patientId);
  const [announcement, setAnnouncement] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  // The position of the alert just acknowledged, until focus has moved on.
  const focusAt = useRef<number | null>(null);

  useEffect(() => {
    if (focusAt.current === null || !alerts.data) return;
    const next = alerts.data[Math.min(focusAt.current, alerts.data.length - 1)];
    (next ? buttons.current.get(next.id) : headingRef.current)?.focus();
    focusAt.current = null;
  }, [alerts.data]);

  function onAcknowledge(alert: PatientAlert, index: number) {
    setFailure(null);
    setAnnouncement("");
    setPendingId(alert.id);
    acknowledge.mutate(alert.id, {
      onSuccess: () => {
        focusAt.current = index;
        const text = describeAlert(alert);
        setAnnouncement(`${text.charAt(0).toUpperCase()}${text.slice(1)} acknowledged.`);
      },
      onError: (error) => setFailure(failureMessage(error)),
      onSettled: () => setPendingId(null),
    });
  }

  return (
    <section aria-labelledby="alerts-title" className="card flex flex-col gap-3">
      <h2 id="alerts-title" ref={headingRef} tabIndex={-1} className="text-xl font-bold">
        Open alerts
      </h2>
      <p role="status" className="font-medium empty:hidden">
        {announcement}
      </p>
      {failure && (
        <p role="alert" className="font-medium text-danger">
          {failure}
        </p>
      )}
      {alerts.isPending && <LoadingPlaceholder label="Loading alerts…" shape="lines" />}
      {alerts.isError && <p role="alert">The alerts could not be loaded.</p>}
      {alerts.data && alerts.data.length === 0 && <p>No open alerts.</p>}
      {alerts.data && alerts.data.length > 0 && (
        <ul className="flex flex-col gap-3">
          {alerts.data.map((alert, index) => {
            const scores = scoresByResponse?.get(alert.responseId);
            return (
              <li
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border-2 border-danger p-3"
              >
                <div>
                  <p className="inline-flex items-center gap-1 font-semibold text-danger">
                    <WarningIcon />
                    {RULE_LABEL[alert.ruleCode]}
                  </p>
                  {scores && (
                    <p>
                      Pain {scores.pain}, fatigue {scores.fatigue}, mobility {scores.mobility}
                    </p>
                  )}
                  <p>
                    Check-in on {longDate(alert.checkInDate)}, total {alert.totalScore}
                  </p>
                </div>
                <button
                  type="button"
                  ref={(element) => {
                    if (element) buttons.current.set(alert.id, element);
                    else buttons.current.delete(alert.id);
                  }}
                  // The accessible name says which alert this is. Set with
                  // aria-label rather than visually hidden text, because some
                  // engines join hidden text without its leading space
                  // ("Acknowledgesevere…", found in S3.4); it starts with the
                  // visible word, so the visible label stays in the name.
                  aria-label={`${pendingId === alert.id ? "Acknowledging" : "Acknowledge"} ${describeAlert(alert)}`}
                  disabled={pendingId === alert.id}
                  onClick={() => onAcknowledge(alert, index)}
                  className="button-primary"
                >
                  {pendingId === alert.id ? "Acknowledging…" : "Acknowledge"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
