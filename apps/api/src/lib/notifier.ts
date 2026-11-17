import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import type { AlertRuleCode } from "../generated/prisma/enums.ts";
import type { AppConfig } from "./config.ts";
import { errorFields, logger } from "./logger.ts";

// Tells the clinician side that an alert was raised (SPEC §4). The message
// carries the patientRef, the rule code and the total, and nothing else: no
// names, emails or answers.

export type AlertNotification = {
  patientRef: string;
  ruleCode: AlertRuleCode;
  totalScore: number;
};

export type Notifier = {
  notify(alert: AlertNotification): Promise<void>;
};

export function alertSubject(alert: AlertNotification): string {
  return `StrideCheck alert: ${alert.ruleCode}`;
}

export function alertMessage(alert: AlertNotification): string {
  return `Patient ${alert.patientRef}: ${alert.ruleCode}, total ${alert.totalScore}.`;
}

// Development: prints the message instead of sending it. Tests pass their own
// notifier to createApp().
export function createConsoleNotifier(): Notifier {
  return {
    async notify(alert) {
      console.log(`[alert notification] ${alertMessage(alert)}`);
    },
  };
}

// A slow or unreachable AWS must not hold the patient's 201 for long: each
// attempt gives up after these times, and there are at most two attempts.
// `throwOnRequestTimeout` is required: without it the SDK only logs a warning
// when `requestTimeout` passes and keeps waiting (checked by hand in S2.3).
const SNS_CONNECTION_TIMEOUT_MS = 1_000;
const SNS_REQUEST_TIMEOUT_MS = 2_000;
const SNS_MAX_ATTEMPTS = 2;

// Production: publishes to the SNS topic, which emails its subscribers. The
// SDK reads AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY from the environment.
export function createSnsNotifier({ topicArn, region }: { topicArn: string; region: string }): Notifier {
  const client = new SNSClient({
    region,
    maxAttempts: SNS_MAX_ATTEMPTS,
    requestHandler: {
      connectionTimeout: SNS_CONNECTION_TIMEOUT_MS,
      requestTimeout: SNS_REQUEST_TIMEOUT_MS,
      throwOnRequestTimeout: true,
    },
  });
  return {
    async notify(alert) {
      await client.send(
        new PublishCommand({ TopicArn: topicArn, Subject: alertSubject(alert), Message: alertMessage(alert) }),
      );
    },
  };
}

// SNS in production, the console everywhere else.
export function createNotifier(config: AppConfig): Notifier {
  if (!config.isProduction) return createConsoleNotifier();
  if (!config.sns) {
    throw new Error("SNS_TOPIC_ARN and AWS_REGION must be set in production");
  }
  return createSnsNotifier(config.sns);
}

// Sends every alert at once and waits for all of them. The check-in is already
// saved, so a failed send never reaches the caller: it is logged with only the
// error's class and code, the patientRef and the rule code.
export async function notifyAll(notifier: Notifier, alerts: readonly AlertNotification[]): Promise<void> {
  const results = await Promise.allSettled(alerts.map((alert) => notifier.notify(alert)));
  results.forEach((result, index) => {
    const alert = alerts[index];
    if (result.status === "fulfilled" || !alert) return;
    const { errorName, errorCode } = errorFields(result.reason);
    logger.error("alert notification failed", {
      errorName,
      ...(errorCode === undefined ? {} : { errorCode }),
      patientRef: alert.patientRef,
      ruleCode: alert.ruleCode,
    });
  });
}
