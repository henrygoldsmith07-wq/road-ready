/* A saved mock must keep its wall-clock deadline across a tab close. Fixtures
 * are synthetic snapshots built with the app's own Core, seeded in localStorage
 * and resumed through the visible banner. */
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

async function seedSnapshot(page, awayMs) {
  await page.evaluate((gap) => {
    const qids = QUESTIONS.slice(0, 5).map((q) => q.id);
    const snap = RoadReadyCore.buildResumeSnapshot({
      mode: "exam", label: "Mock Exam", pack: "generic", backTo: "home",
      qids, i: 0, answers: [], timeLeft: 600, savedAt: Date.now() - gap,
    });
    localStorage.setItem("roadready.session.v1", JSON.stringify(snap));
  }, awayMs);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) await page.click("#obSkip");
  await expect(page.locator("#resumeBanner")).toBeVisible();
  await page.locator("#resumeBanner button", { hasText: "Resume" }).click();
}

test("a resumed mock loses the minutes spent away from the tab", async ({ page }) => {
  const errors = await freshApp(page);
  await seedSnapshot(page, 300_000); // five minutes away from a ten-minute sitting
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  await expect(page.locator("#qTimer")).toHaveText(/^\s*[45]:\d{2}\s*$/);
  expect(errors).toEqual([]);
});

test("a mock whose saved deadline has passed submits on resume", async ({ page }) => {
  const errors = await freshApp(page);
  await seedSnapshot(page, 700_000); // longer away than the saved ten minutes
  await expect(page.locator("#view-results")).toHaveClass(/active/);
  await expect(page.locator("#resultScore")).toContainText("%");
  expect(errors).toEqual([]);
});
