/* Settings regressions: a wipe keeps the jurisdiction, and best hazard score
   is shown on the scale a run actually uses. */
import { test, expect } from "@playwright/test";

async function seed(page, settings = {}, fields = {}) {
  await page.goto("/");
  await page.evaluate(({ settings, fields }) => {
    const state = window.RoadReadyCore.defaultState();
    state.onboarded = true;
    Object.assign(state.settings, settings);
    Object.assign(state, fields);
    localStorage.setItem("roadready.v1", JSON.stringify(state));
  }, { settings, fields });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
}

test("erasing progress keeps the chosen jurisdiction and theme", async ({ page }) => {
  await seed(page, { statePack: "CA", theme: "light" }, { answered: 12 });
  await page.click('#bottomNav button[data-nav="stats"]');
  await page.click("#btnOpenSettings");
  page.once("dialog", (d) => d.accept());
  await page.click("#btnResetAll");
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")));
  expect(after.settings.statePack).toBe("CA");
  expect(after.settings.theme).toBe("light");
  expect(after.answered).toBe(0);
});

test("hazard best score is shown as points, not against the whole bank", async ({ page }) => {
  await seed(page, {}, { hazardBest: 60, hazardPct: 1 });
  const label = page.locator("#hazardBestLabel");
  await expect(label).toContainText("60 pts");
  await expect(label).not.toContainText("175");
});
