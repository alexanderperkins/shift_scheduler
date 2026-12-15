import { expect, test } from "@playwright/test";

// Park Cleanup's north shift (Draft Test Club demo data): nobody is on it and Ana has no other shift
// that day, so she can always sign up. draftDemoAt moves its date forward, so it never ends.
const SHIFT_ID = "pc-north";

test("a volunteer signs up for an open shift, sees it in My shifts, then withdraws", async ({
  page,
}) => {
  await page.goto("/signin?callbackUrl=%2Fvolunteer%2Fshifts");
  await page.getByRole("button", { name: /Sign in as Ana/ }).click();
  await expect(page).toHaveURL(/\/volunteer\/shifts$/);
  // The Sign up / Withdraw forms only work once React has hydrated them.
  await page.waitForLoadState("networkidle");

  const myShifts = page.locator('[data-section="my-shifts"]');
  const myRow = myShifts.locator(`[data-my-shift-id="${SHIFT_ID}"]`);
  const row = page.locator(`tr[data-shift-id="${SHIFT_ID}"]`);
  await expect(myShifts).toBeVisible();
  await expect(myRow).toHaveCount(0);

  await row.getByRole("button", { name: "Sign up" }).click();

  await expect(myRow).toBeVisible();
  await expect(myRow).toContainText("Park Cleanup");
  await expect(myRow).toContainText("Back Bay Fens, Boston, MA");
  const withdraw = row.getByRole("button", { name: "Withdraw" });
  await expect(withdraw).toBeEnabled();

  await withdraw.click();

  await expect(myRow).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Sign up" })).toBeEnabled();
});
