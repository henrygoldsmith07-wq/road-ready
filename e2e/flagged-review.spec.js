/* Competitor-sourced behaviour: in a timed mock, a flagged question can be
 * revisited before submitting. Road Ready's adaptation is deliberately
 * read-only — a mock answer is never recorded twice and the clock keeps
 * running. Verified through the normal exam entry point. */
import { test, expect } from "@playwright/test";

async function freshApp(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  const onboarding = page.locator("#onboarding");
  const skip = page.locator("#obSkip");
  await Promise.race([onboarding.waitFor({ state: "hidden" }), skip.waitFor({ state: "visible" })]);
  if (await onboarding.isVisible()) {
    await skip.click();
    await onboarding.waitFor({ state: "hidden" });
  }
  return errors;
}

test("a flagged mock question can be revisited without changing the answer ledger", async ({ page }) => {
  const errors = await freshApp(page);
  await page.locator('#bottomNav button[data-nav="exam"]').click();
  await page.locator('.setup-row:has-text("Quick Check")').click();
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  await expect(page.locator("#btnFlagJump")).toBeVisible(); // exam mode only

  const q1 = (await page.locator("#qText").textContent()).trim();
  await page.locator("#btnFlag").click();
  await expect(page.locator("#btnFlag")).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("1");
  await expect.poll(() => page.locator("#qCounter").innerText()).not.toBe("Q 1/10");
  await page.keyboard.press("1");
  await expect(page.locator("#qCounter")).toHaveText("Q 3/10");

  await expect(page.locator("#btnFlagJump")).toBeVisible();
  const before = await page.evaluate(() => session.answers.length);
  await page.locator("#btnFlagJump").click();
  await expect(page.locator("#qCounter")).toHaveText("Q 1/10");
  await expect(page.locator("#qText")).toHaveText(q1);
  await expect(page.locator("#flagReviewNote")).toBeVisible();
  await expect(page.locator("#btnNext")).toHaveText("Back to Q 3");

  // A reviewed question is read-only: another click cannot add a second answer.
  await page.locator("#choices .choice").nth(1).click();
  expect(await page.evaluate(() => session.answers.length)).toBe(before);

  await page.locator("#btnNext").click();
  await expect(page.locator("#qCounter")).toHaveText("Q 3/10");
  await expect(page.locator("#flagReviewNote")).toBeHidden();

  page.once("dialog", (d) => d.accept()); // Submit asks for confirmation
  await page.locator("#btnQuit").click();
  await expect(page.locator("#view-results")).toHaveClass(/active/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.session.v1") || "null"))).toBeNull();
  expect(errors).toEqual([]);
});
