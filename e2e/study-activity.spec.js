/* Study activity graph, verified through the normal Progress screen with
 * synthetic on-device history and with real answers in a practice session. */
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

test("Progress charts real local-day answer history with exact accessible values", async ({ page }) => {
  const errors = await freshApp(page);
  const seeded = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("roadready.v1") || "{}");
    raw.v = 2;
    const today = RoadReadyCore.localDay(Date.now());
    const day = (n) => RoadReadyCore.localDayBefore(today, n);
    raw.daily = { [day(27)]: 4, [day(1)]: 9, [today]: 3, [day(28)]: 999 };
    localStorage.setItem("roadready.v1", JSON.stringify(raw));
    return { today, oldest: day(27), yesterday: day(1) };
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) await page.click("#obSkip");
  await openProgress(page);

  await expect(page.locator("#activitySummary")).toContainText("16 answers across 3 active days");
  await expect(page.locator("#activitySummary")).toContainText(seeded.yesterday + " with 9");
  await expect(page.locator("#activitySummary")).toContainText("counts answers, right or wrong");
  const days = page.locator("#activityChart .activity-day");
  await expect(days).toHaveCount(28);
  await expect(days.first()).toHaveAttribute("title", seeded.oldest + ": 4 answers");
  await expect(days.nth(26)).toHaveAttribute("title", seeded.yesterday + ": 9 answers");
  await expect(days.last()).toHaveAttribute("title", seeded.today + ": 3 answers");
  await expect(page.locator("#activityStart")).toHaveText(seeded.oldest);
  await expect(page.locator("#activityEnd")).toContainText(seeded.today);
  await expect(page.locator("#activityEmpty")).toBeHidden();

  const rows = page.locator("#activityTable tbody tr");
  await expect(rows).toHaveCount(28);
  await expect(rows.nth(26).locator("td")).toHaveText("9");
  await expect(rows.last().locator("td")).toHaveText("3");
  expect(await page.locator("#activityChart").getAttribute("aria-label")).toContain("16 answers");

  const taller = await days.nth(26).locator(".activity-bar").evaluate((el) => el.getBoundingClientRect().height);
  const shorter = await days.last().locator(".activity-bar").evaluate((el) => el.getBoundingClientRect().height);
  expect(taller).toBeGreaterThan(shorter);
  expect(errors).toEqual([]);
});

test("Progress is honest when there is no history yet", async ({ page }) => {
  const errors = await freshApp(page);
  await openProgress(page);
  await expect(page.locator("#activitySummary")).toContainText("No answers recorded in the last 28 days");
  await expect(page.locator("#activityEmpty")).toBeVisible();
  await expect(page.locator("#activityChart .activity-day")).toHaveCount(28);
  await expect(page.locator("#activityTable tbody tr")).toHaveCount(28);
  await expect(page.locator("#activityTable tbody tr").first().locator("td")).toHaveText("0");
  expect(errors).toEqual([]);
});

test("answers given in a real practice session appear on today's bar", async ({ page }) => {
  const errors = await freshApp(page);
  await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
  await page.locator("#topicGrid .topic-card").first().click();
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  await page.keyboard.press("1");
  await expect(page.locator("#feedback")).toBeVisible();
  await page.click("#btnNext");
  await page.keyboard.press("1");
  await expect(page.locator("#feedback")).toBeVisible();
  await page.click("#btnQuit");
  await page.locator("#btnHomeR").click();
  await openProgress(page);

  const todayCount = Number(await page.locator("#activityTable tbody tr").last().locator("td").textContent());
  expect(todayCount).toBeGreaterThanOrEqual(2);
  await expect(page.locator("#activityEmpty")).toBeHidden();
  expect(errors).toEqual([]);
});
