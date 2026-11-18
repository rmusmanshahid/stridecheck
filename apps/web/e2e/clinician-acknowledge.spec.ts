import { expect, test } from "@playwright/test";

// SPEC §8 test 17: the clinician logs in, sees the severe patient among the
// patients at the top with an alert, opens the record, acknowledges, and the
// alert count drops. Uses the seeded data, where SC-0003's check-in today
// tripped SEVERE_ITEM; run `pnpm seed` before each run (CI does). It does
// not depend on test 16 (the patient's check-in), which may run before or
// after it, or alongside it.
test("clinician acknowledges the severe patient's alert and the alert count drops", async ({ page }) => {
  // In CI, `next dev` builds /clinician and the record page on their first
  // visit, which can take most of the default 30 s; this allows three times that.
  test.slow();

  await page.goto("/login");
  await page.getByLabel("Email").fill("dr.khan@example.test");
  await page.getByLabel("Password").fill("stridecheck-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/clinician$/);

  const table = page.getByRole("table", { name: /^Patients by concern/ });
  const rowOf = (patientRef: string) =>
    table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: patientRef }) });
  const severe = rowOf("SC-0003");

  // The severe patient has an alert, and is among the patients at the top:
  // every row above it has an open alert too.
  await expect(severe).toContainText("Alert (1)");
  await expect(severe.getByRole("img", { name: "Warning" })).toBeVisible();
  const refs = await table.getByRole("rowheader").allTextContents();
  for (const ref of refs.slice(0, refs.indexOf("SC-0003"))) {
    await expect(rowOf(ref)).toContainText("Alert (");
  }

  await severe.getByRole("link", { name: "SC-0003" }).click();
  await expect(page.getByRole("heading", { name: "SC-0003 · Test Patient Three" })).toBeVisible();
  await page.getByRole("button", { name: /^Acknowledge severe score alert from / }).click();
  await expect(page.getByText("No open alerts.")).toBeVisible();

  await page.getByRole("link", { name: "Back to your patients" }).click();
  await expect(severe).toContainText("None");
  await expect(severe.getByRole("img", { name: "Warning" })).toHaveCount(0);
});
