/* Keyboard regressions for the flashcard view and the onboarding choices. */
import { test, expect } from "@playwright/test";

async function flashcards(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#app")).toBeVisible();
  await page.click("#obSkip");
  await page.click('#bottomNav button[data-nav="flashcards"]');
  await expect(page.locator("#view-flashcards")).toHaveClass(/active/);
}

test("flipping the card takes one key press, not two cancelling toggles", async ({ page }) => {
  await flashcards(page);
  const card = page.locator("#flashcard");
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Space");
  await expect(card).toHaveAttribute("aria-expanded", "false");
});

test("clicking the card still flips it", async ({ page }) => {
  await flashcards(page);
  await page.click("#flashcard");
  await expect(page.locator("#flashcard")).toHaveAttribute("aria-expanded", "true");
});

test("Enter on an adjacent button activates that button, not the card", async ({ page }) => {
  await flashcards(page);
  const before = await page.locator("#fcCounter").textContent();
  await page.locator("#btnFcNext").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#fcCounter")).not.toHaveText(before);
  await expect(page.locator("#flashcard")).toHaveAttribute("aria-expanded", "false");
});

test("onboarding appearance choices announce their selected state", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#onboarding")).toBeVisible();
  // Appearance and read-aloud live on step 2; advance until that step is shown.
  for (let i = 0; i < 3 && !(await page.locator("#obThemeLight").isVisible()); i++) {
    await page.click("#obNext");
  }
  await expect(page.locator("#obThemeLight")).toBeVisible();
  await expect(page.locator("#obThemeDark")).toHaveAttribute("aria-pressed", "true");
  await page.click("#obThemeLight");
  await expect(page.locator("#obThemeLight")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#obThemeDark")).toHaveAttribute("aria-pressed", "false");
  await page.click("#obTtsOn");
  await expect(page.locator("#obTtsOn")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#obTtsOff")).toHaveAttribute("aria-pressed", "false");
});
