/* WCAG audits via axe-core on the main views — no disabled rules.
 *
 * The color-contrast exemption is gone on purpose: the monochrome theme is
 * audited in BOTH light and dark modes, so a contrast regression fails CI
 * instead of being waved through as "intentional". Muted colors are allowed;
 * unreadable ones are not.
 */
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/* Wait for the settled, ready DOM rather than guessing a duration: mid-transition
   colors are not the colors users rest on. This is the same app-ready + forced
   reflow + double-frame flush freshApp uses at load, applied after interactions. */
async function scan(page) {
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  await page.evaluate(() => {
    void document.body.offsetWidth; // reflow
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((v) => ["critical", "serious"].includes(v.impact));
}

/* Deterministic first-run gate. Sampling `isVisible()` once can race the first
   paint and leave the modal covering the app. Wait until the layer settles into
   one of two stable states — hidden (returning learner) or its Skip button
   visible (first run) — then dismiss it if it is present. */
async function dismissOnboarding(page) {
  // data-app-ready is set after the app has committed the first-run state
  // (showOnboarding()/the hidden branch run just before it), so this rules out
  // the transient pre-paint `hidden` state a raw isVisible() can sample.
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  const onboarding = page.locator("#onboarding");
  const skip = page.locator("#obSkip");
  await Promise.race([
    onboarding.waitFor({ state: "hidden" }),
    skip.waitFor({ state: "visible" }),
  ]);
  if (await onboarding.isVisible()) {
    await skip.click();
    await onboarding.waitFor({ state: "hidden" });
  }
}

async function freshApp(page, theme) {
  // Emulate reduced motion so CSS transitions never run while axe samples
  // colors — mid-transition colors are not the colors users rest on, and the
  // stylesheet already flattens animations under prefers-reduced-motion.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  await dismissOnboarding(page);
  // Switch themes through the real toggle: applyTheme is synchronous, so the
  // DOM attributes and CSS custom properties are consistent before scanning.
  // (Seeding localStorage races the first paint on WebKit and samples colors
  // from two themes at once, which is not a state a user ever sees.)
  if (theme === "light") {
    await page.locator("#btnTheme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  }
  // WebKit updates the data-theme attribute before it recalculates custom
  // properties, and individual descendants can settle later than <body>. Axe
  // samples computed colours, so wait for every element it audits to agree.
  const text = theme === "light" ? "rgb(16, 16, 18)" : "rgb(244, 244, 245)";
  const bg = theme === "light" ? "rgb(250, 250, 250)" : "rgb(11, 11, 13)";
  await expect.poll(() => page.evaluate(() => {
    const color = (selector) => {
      const el = document.querySelector(selector);
      return el ? window.getComputedStyle(el).color : null;
    };
    return {
      bg: window.getComputedStyle(document.body).backgroundColor,
      body: color("body"),
      brand: color(".brand-name"),
      greeting: color("#greeting"),
    };
  }), { timeout: 15000 }).toEqual({ bg, body: text, brand: text, greeting: text });
  // WebKit can report stale compositing layers to axe right after a reload.
  // Force a full style/layout flush plus an extra frame before scanning.
  await page.evaluate(() => {
    void document.body.offsetWidth; // reflow
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

test.describe("axe WCAG audits", () => {
  for (const theme of [null, "light", "dark"]) {
    const label = theme ? `${theme} theme` : "default theme";
    test.describe(label, () => {
      test.beforeEach(async ({ page }) => {
        await freshApp(page, theme);
      });

      for (const nav of ["home", "stats", "guide", "flashcards", "sources"]) {
        test(`no critical/serious violations on ${nav}`, async ({ page }) => {
          if (nav === "sources") {
            // The ledger is reached from the Study Guide, not the bottom nav.
            await page.locator('#bottomNav button[data-nav="guide"]').click();
            await page.locator("#btnSources").click();
          } else if (nav !== "home") {
            await page.locator(`#bottomNav button[data-nav="${nav}"]`).click();
          }
          const violations = await scan(page);
          expect(violations, JSON.stringify(violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target) })))).toEqual([]);
        });
      }

      test("quiz view stays clean mid-session", async ({ page }) => {
        // The topic grid lives inside a collapsed <details> for fresh users
        // (the plan stays primary) — expand it before choosing a topic.
        await page.locator("#topicGrid").evaluate((grid) => {
          const details = grid.closest("details");
          if (details) details.open = true;
        });
        await page.locator("#topicGrid .topic-card").first().click();
        await expect(page.locator(".choice")).toHaveCount(4);
        const violations = await scan(page);
        expect(violations).toEqual([]);
      });

      test("results view stays clean after a practice set", async ({ page }) => {
        await page.locator('#bottomNav button[data-nav="practice"]').click();
        await page.locator("#setupList .setup-row:not(.is-disabled)").first().click();
        await expect(page.locator("#view-quiz")).toHaveClass(/active/);
        await expect(page.locator(".choice")).toHaveCount(4);
        await page.keyboard.press("1");
        await expect(page.locator("#feedback")).toBeVisible();
        await page.locator("#btnQuit").click();
        await expect(page.locator("#view-results")).toHaveClass(/active/);
        const violations = await scan(page);
        expect(violations).toEqual([]);
      });

    });
  }

  test("the first-run card is clean before the app is un-locked", async ({ page }) => {
    // The onboarding card is a modal layer over an inert app; scan it as a
    // first-run learner actually meets it, not after skipping it.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator("#onboarding")).toBeVisible();
    await page.evaluate(() => {
      void document.body.offsetWidth;
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const violations = await scan(page);
    expect(violations, JSON.stringify(violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target) })))).toEqual([]);
  });
});
