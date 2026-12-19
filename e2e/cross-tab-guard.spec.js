/* Data integrity: two open tabs must not silently overwrite each other's
 * newer saved progress. Fixtures are ordinary on-device study actions. */
import { test, expect } from "@playwright/test";

async function dismissOnboarding(page) {
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) {
    await page.click("#obSkip");
    await page.locator("#onboarding").waitFor({ state: "hidden" });
  }
}

async function boot(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await dismissOnboarding(page);
}

const answered = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1") || "{}").answered || 0);

test("a stale tab becomes read-only and cannot overwrite newer progress", async ({ page, context }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push("A: " + e.message));
  await boot(page);

  await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
  await page.locator("#topicGrid .topic-card").first().click();
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  await page.locator("#choices .choice").first().click();
  await page.locator("#btnNext").click();
  await expect.poll(() => answered(page)).toBe(1);

  // A second tab in the same browser context shares localStorage.
  const second = await context.newPage();
  second.on("pageerror", (e) => errors.push("B: " + e.message));
  await second.goto("/");
  await dismissOnboarding(second);
  await expect(second.locator("#tabStaleBanner")).toBeHidden();

  // Newer answers land in the first tab while the second is still open.
  await page.locator("#choices .choice").first().click();
  await page.locator("#btnNext").click();
  await expect.poll(() => answered(page)).toBe(2);

  await expect(second.locator("#tabStaleBanner")).toBeVisible();
  await expect(second.locator("#tabStaleBanner")).toContainText(/read-only/i);

  // The stale tab may still be used for reading, but its saves are discarded.
  await second.locator('#bottomNav button[data-nav="home"]').click();
  await second.locator("#topicBrowser").evaluate((d) => { d.open = true; });
  await second.locator("#topicGrid .topic-card").first().click();
  await second.locator("#choices .choice").first().click();
  await second.locator("#btnNext").click();
  expect(await answered(page)).toBe(2);

  await second.locator("#tabStaleBanner button", { hasText: "Reload" }).click();
  await dismissOnboarding(second);
  await expect(second.locator("#tabStaleBanner")).toBeHidden();
  expect(await answered(second)).toBe(2);
  expect(errors).toEqual([]);
});
