import { expect, test } from "@playwright/test";

// SPEC §8 test 16, first half (the severe check-in is added in S2.7).
// Uses the seeded demo patient: run `pnpm seed` first.
test("patient logs in, sees their name, and logs out", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("patient.one@example.test");
  await page.getByLabel("Password").fill("stridecheck-demo");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/patient$/);
  await expect(page.getByRole("banner")).toContainText("Signed in as Test Patient One");

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to StrideCheck" })).toBeVisible();

  // The session is really gone, not just the page: the patient page sends us back.
  await page.goto("/patient");
  await expect(page).toHaveURL(/\/login$/);
});
