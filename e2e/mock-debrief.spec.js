/* Mock debrief comparison: the previous sitting's repeated-misconception count
 * and coverage are stored on its exam row, so the next sitting of the same
 * length can report what actually changed — and a legacy row with no recorded
 * count is never called "new". */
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

async function seedPreviousQuickCheck(page, row) {
  await page.evaluate((prev) => {
    const key = "roadready.v1";
    const s = JSON.parse(localStorage.getItem(key) || "{}");
    s.v = 2;
    s.exams = [Object.assign({ date: Date.now() - 60000, label: "Quick Check", pct: 0.5, correct: 5, total: 10, pass: false }, prev)];
    localStorage.setItem(key, JSON.stringify(s));
  }, row);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) await page.click("#obSkip");
}

async function takeQuickCheck(page) {
  await page.locator('#bottomNav button[data-nav="exam"]').click();
  await page.locator('.setup-row:has-text("Quick Check")').click();
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  for (let i = 0; i < 30; i++) {
    if (await page.locator("#view-results").evaluate((el) => el.classList.contains("active"))) break;
    const before = await page.locator("#qCounter").innerText();
    await page.keyboard.press("1");
    await expect.poll(async () => {
      if (await page.locator("#view-results").evaluate((el) => el.classList.contains("active"))) return "results";
      return await page.locator("#qCounter").innerText();
    }, { timeout: 15000 }).not.toBe(before);
  }
  await expect(page.locator("#view-results")).toHaveClass(/active/);
}

test("a quick check reports coverage and repeated-mistake changes against the previous sitting", async ({ page }) => {
  const errors = await freshApp(page);
  await seedPreviousQuickCheck(page, { repeatedMisconceptions: 0, coveragePct: 0 });
  await takeQuickCheck(page);
  const debrief = await page.locator("#debrief").textContent();
  expect(debrief).toContain("Changes since your last mock");
  expect(debrief).toMatch(/Coverage \+\d+%/);
  // The sitting's own row now records what the next comparison needs.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).exams.slice(-1)[0]);
  expect(typeof stored.coveragePct).toBe("number");
  expect(typeof stored.repeatedMisconceptions).toBe("number");
  expect(errors).toEqual([]);
});

test("a legacy previous row with no recorded count is not called new", async ({ page }) => {
  const errors = await freshApp(page);
  await seedPreviousQuickCheck(page, {});
  await takeQuickCheck(page);
  const debrief = await page.locator("#debrief").textContent();
  expect(debrief).toContain("Changes since your last mock");
  expect(debrief).not.toMatch(/new repeated mistake/i);
  expect(debrief).not.toMatch(/fewer repeated mistake/i);
  expect(errors).toEqual([]);
});
