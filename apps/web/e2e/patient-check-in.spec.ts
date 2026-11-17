import { expect, test } from "@playwright/test";

// SPEC §8 test 16: the patient logs in, submits a severe score, sees the
// confirmation and logs out. Uses the seeded demo patient SC-0001, whose
// check-in for today the seed leaves free; a run uses it up, so run
// `pnpm seed` before each run (CI does).
test("patient logs in, submits a severe score, sees the confirmation, and logs out", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("patient.one@example.test");
  await page.getByLabel("Password").fill("stridecheck-demo");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/patient$/);
  await expect(page.getByRole("banner")).toContainText("Signed in as Test Patient One");

  // Pain 8 is severe (SEVERE_ITEM fires at 8 or above).
  const choose = (question: string, score: string) =>
    page.getByRole("group", { name: question }).getByRole("radio", { name: score, exact: true }).check();
  await choose("How much pain have you had today?", "8");
  await choose("How tired have you felt today?", "2");
  await choose("How difficult has it been to move around today?", "2");
  await page.getByRole("checkbox", { name: "Heel slides" }).check();
  await page.getByRole("button", { name: "Submit check-in" }).click();

  await expect(page.getByText("Thank you. Your check-in for today is saved.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "You have checked in today" })).toBeVisible();
  // Patients never see alerts, even after a check-in that raised one.
  await expect(page.getByRole("main")).not.toContainText(/alert|severe|worsening/i);

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to StrideCheck" })).toBeVisible();

  // The session is really gone, not just the page: the patient page sends us back.
  await page.goto("/patient");
  await expect(page).toHaveURL(/\/login$/);
});
