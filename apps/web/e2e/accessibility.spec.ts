import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo, test } from "@playwright/test";

// SPEC §8 test 18: axe on /login, /patient and /clinician. Fails on serious or
// critical violations of the WCAG 2.0 and 2.1 A and AA rules (SPEC §7); minor
// and moderate ones do not fail, and every result is attached to the report.
// Findings and fixes are recorded in docs/accessibility.md.
//
// /patient is scanned as SC-0001 with today's check-in form showing: the seed
// leaves SC-0001's today free, and in CI this file runs before test 16 (which
// submits as SC-0001) because CI runs the e2e files one at a time in
// alphabetical order (playwright.config.ts). Locally, run `pnpm seed` first.

const WCAG_A_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectNoSeriousViolations(page: Page, testInfo: TestInfo): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_A_AA).analyze();
  await testInfo.attach("axe-results.json", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });
  const serious = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map(
      (violation) =>
        `${violation.impact} ${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(" ")).join("; ")})`,
    );
  expect(serious, "serious or critical axe violations").toEqual([]);
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("stridecheck-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("/login has no serious or critical accessibility violations", async ({ page }, testInfo) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

  await expectNoSeriousViolations(page, testInfo);
});

test("/patient with today's check-in form has no serious or critical accessibility violations", async ({ page }, testInfo) => {
  // In CI, `next dev` builds /patient on its first visit (as for test 17).
  test.slow();
  await signIn(page, "patient.one@example.test");
  await expect(page).toHaveURL(/\/patient$/);
  // The form, not the "checked in" view: see the note at the top.
  await expect(page.getByRole("button", { name: "Submit check-in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your exercise plan" })).toBeVisible();

  await expectNoSeriousViolations(page, testInfo);
});

test("/clinician has no serious or critical accessibility violations", async ({ page }, testInfo) => {
  test.slow();
  await signIn(page, "dr.khan@example.test");
  await expect(page).toHaveURL(/\/clinician$/);
  await expect(page.getByRole("table", { name: /^Patients by concern/ }).getByRole("rowheader")).toHaveCount(5);

  await expectNoSeriousViolations(page, testInfo);
});
