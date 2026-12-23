/* Mock score trend, verified through the normal Progress screen: only
 * official-format simulations are plotted, every point has an exact value,
 * and a real quick check stays in Exam history without faking a trend. */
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

async function openProgress(page) {
  await page.locator('#bottomNav button[data-nav="stats"]').click();
  await expect(page.locator("#view-stats")).toHaveClass(/active/);
}

test("Progress plots official-format mocks with exact values and excludes other formats", async ({ page }) => {
  const errors = await freshApp(page);
  await page.evaluate(() => {
    const key = "roadready.v1";
    const s = JSON.parse(localStorage.getItem(key) || "{}");
    s.v = 2;
    s.exams = [
      { date: Date.now() - 400000, label: "CA Simulation", pct: 0.72, correct: 36, total: 50, pass: false, official: true },
      { date: Date.now() - 300000, label: "CA Simulation", pct: 0.84, correct: 42, total: 50, pass: true, official: true },
      { date: Date.now() - 200000, label: "CA Simulation", pct: 0.78, correct: 39, total: 50, pass: false, official: true },
      { date: Date.now() - 100000, label: "CA Simulation", pct: 0.92, correct: 46, total: 50, pass: true, official: true },
      { date: Date.now() - 50000, label: "Test-Day Simulation", pct: 0.88, correct: 44, total: 50, pass: false, official: true, tag: "test-day",
        theory: { correct: 44, total: 50, minCorrect: 43 }, hazard: { pts: 30, max: 70, passPts: 41 } },
      { date: Date.now(), label: "Quick Check", pct: 0.7, correct: 7, total: 10, pass: false },
    ];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) await page.click("#obSkip");
  await openProgress(page);

  await expect(page.locator("#mockTrendSummary")).toContainText("4 official simulations");
  await expect(page.locator("#mockTrendSummary")).toContainText("latest 92% (46/50)");
  await expect(page.locator("#mockTrendSummary")).toContainText("best 92%");
  await expect(page.locator("#mockTrendSummary")).toContainText("2 cleared their own pass bar");
  await expect(page.locator("#mockTrendSummary")).toContainText("2 other exams");
  await expect(page.locator("#mockTrendEmpty")).toBeHidden();
  // The summary line averages like-for-like: the last three sittings mix
  // 50-question simulations with a 10-question Quick Check, so it reports the
  // mean percentage (83%) instead of a raw-count fraction over one sitting's
  // total ("32/50").
  await expect(page.locator("#progressSummary")).toContainText("Your last 3 mocks averaged 83%.");
  await expect(page.locator("#progressSummary")).not.toContainText("32/50");
  const points = page.locator("#mockTrendChart .mock-point");
  await expect(points).toHaveCount(4);
  await expect(page.locator("#mockTrendChart .mock-point.pass")).toHaveCount(2);
  await expect(points.last()).toHaveAttribute("title", /46\/50/);
  await expect(points.last()).toHaveClass(/is-latest/);

  const rows = page.locator("#mockTrendTable tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(3).locator("td").nth(1)).toHaveText("92% (46/50)");
  await expect(rows.nth(3).locator("td").nth(2)).toHaveText("Passed");
  expect(await page.locator("#mockTrendChart").getAttribute("aria-label")).toContain("best 92%");

  // The excluded formats remain visible in the ordinary exam history list.
  await expect(page.locator('#historyList li:has-text("Test-Day Simulation")')).toHaveCount(1);
  await expect(page.locator('#historyList li:has-text("Quick Check")')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("Progress is honest when there is no official simulation yet", async ({ page }) => {
  const errors = await freshApp(page);
  await openProgress(page);
  await expect(page.locator("#mockTrendSummary")).toContainText("No official simulations yet");
  await expect(page.locator("#mockTrendEmpty")).toBeVisible();
  await expect(page.locator("#mockTrendChart .mock-point")).toHaveCount(0);
  await expect(page.locator("#mockTrendTable tbody tr")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a real quick check is logged but does not invent an official trend point", async ({ page }) => {
  const errors = await freshApp(page);
  await page.locator('#bottomNav button[data-nav="exam"]').click();
  await page.locator('.setup-row:has-text("Quick Check")').click();
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  for (let i = 0; i < 12; i++) {
    if (await page.locator("#view-results").evaluate((el) => el.classList.contains("active"))) break;
    const before = await page.locator("#qCounter").innerText();
    await page.keyboard.press("1");
    await expect.poll(async () => {
      if (await page.locator("#view-results").evaluate((el) => el.classList.contains("active"))) return "results";
      return await page.locator("#qCounter").innerText();
    }, { timeout: 15000 }).not.toBe(before);
  }
  await expect(page.locator("#view-results")).toHaveClass(/active/);
  await openProgress(page);
  await expect(page.locator("#historyList li")).not.toHaveCount(0);
  await expect(page.locator("#mockTrendChart .mock-point")).toHaveCount(0);
  await expect(page.locator("#mockTrendEmpty")).toBeVisible();
  expect(errors).toEqual([]);
});
