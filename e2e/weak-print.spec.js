/* One-page weak-spots print sheet, adapted from DMV Prep's documented
 * "Print a one-page cheat sheet of your weak spots" behaviour. Verified from
 * the normal Stats screen with synthetic, on-device fixtures. */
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

test("the Stats print action builds a one-page sheet from measured weak areas", async ({ page, browserName }) => {
  const errors = await freshApp(page);
  const expected = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("roadready.v1") || "{}");
    raw.v = 2;
    raw.qstats = {};
    const cat = Object.keys(CATEGORIES).slice(0, 2);
    const q1 = QUESTIONS.filter((q) => q.cat === cat[0]).slice(0, 6);
    q1.forEach((q) => { raw.qstats[q.id] = { seen: 6, correct: 1, wrong: 5, lastSeen: Date.now() }; });
    raw.answered = 24;
    raw.correctCount = 8;
    raw.exams = [{ date: Date.now(), label: "Quick Check", pct: 0.6, correct: 6, total: 10, pass: false, durationSec: 300 }];
    localStorage.setItem("roadready.v1", JSON.stringify(raw));
    return { name: CATEGORIES[cat[0]].name, count: q1.length };
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) await page.click("#obSkip");
  await page.locator('#bottomNav button[data-nav="stats"]').click();
  await expect(page.locator("#view-stats")).toHaveClass(/active/);

  await page.evaluate(() => { window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; });
  await expect(page.locator("#weakPrintSheet")).toBeHidden();
  await page.locator("#btnPrintWeakSpots").click();
  expect(await page.evaluate(() => window.__printCalls)).toBe(1);

  await expect(page.locator("#wpsTitle")).toContainText("weak spots sheet");
  await expect(page.locator("#wpsFacts")).toContainText("24 (33% correct)");
  await expect(page.locator("#wpsFacts")).toContainText("6/10");
  await expect(page.locator("#wpsWeak")).toContainText(expected.name);
  await expect(page.locator("#wpsWeak")).toContainText(/mastery/);
  await expect(page.locator("#wpsNext")).toContainText(expected.name);
  await expect(page.locator("#wpsFooter")).toContainText("not a predicted pass probability");
  await expect(page.locator("#wpsFooter")).toContainText("practical-driving readiness");

  // Print media must show only the sheet, in one compact black-on-white page.
  await page.emulateMedia({ media: "print" });
  expect(await page.locator("#weakPrintSheet").evaluate((el) => window.getComputedStyle(el).display)).not.toBe("none");
  expect(await page.locator("#app").evaluate((el) => window.getComputedStyle(el).display)).toBe("none");
  expect(await page.locator("#wpsWeak").evaluate((el) => window.getComputedStyle(el).listStyle)).toContain("none");

  // Real print rendering: Chromium's PDF must be exactly one A4 page.
  // page.pdf() is Chromium-only (Playwright API); WebKit still runs the
  // print-media checks above.
  if (browserName === "chromium") {
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    const pages = pdf.toString("latin1").match(/\/Count\s+(\d+)/);
    expect(pages && Number(pages[1])).toBe(1);
  }
  expect(errors).toEqual([]);
});

test("a full sheet with the maximum five weak areas still fits one page", async ({ page, browserName }) => {
  const errors = await freshApp(page);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("roadready.v1") || "{}");
    raw.v = 2;
    raw.qstats = {};
    Object.keys(CATEGORIES).slice(0, 5).forEach((cat) => {
      QUESTIONS.filter((q) => q.cat === cat).slice(0, 4).forEach((q) => {
        raw.qstats[q.id] = { seen: 5, correct: 1, wrong: 4, lastSeen: Date.now() };
      });
    });
    raw.answered = 40;
    raw.correctCount = 10;
    localStorage.setItem("roadready.v1", JSON.stringify(raw));
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  if (await page.locator("#onboarding").isVisible()) await page.click("#obSkip");
  await page.locator('#bottomNav button[data-nav="stats"]').click();
  await page.evaluate(() => { window.print = () => {}; });
  await page.locator("#btnPrintWeakSpots").click();
  expect(await page.locator("#wpsWeak li").count()).toBe(5);

  await page.emulateMedia({ media: "print" });
  if (browserName === "chromium") {
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    const pages = pdf.toString("latin1").match(/\/Count\s+(\d+)/);
    expect(pages && Number(pages[1])).toBe(1);
  }
  expect(errors).toEqual([]);
});
