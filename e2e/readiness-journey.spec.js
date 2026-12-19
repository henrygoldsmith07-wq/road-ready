/* Preparation-to-readiness journey, through the normal UI:
 *   1. fresh learner -> honest "Not Started" + explicit criteria
 *   2. a named weak area -> one tap into a real drill of that topic
 *   3. reload -> progress, weak-area action and criteria all persist
 * No invented facts: the seeded state uses the bank's own category ids. */
import { test, expect } from "@playwright/test";

async function dismissOnboarding(page) {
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

async function freshApp(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  await dismissOnboarding(page);
  return errors;
}

/* Seed two categories with weak-but-attempted statistics so the coach's
 * strongAndRiskTopics() really names them as risk areas. */
async function seedWeakAreas(page) {
  return page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("roadready.v1") || "{}");
    raw.v = 2;
    raw.qstats = raw.qstats || {};
    const cats = Object.keys(CATEGORIES).slice(0, 2);
    for (const cat of cats) {
      const qs = QUESTIONS.filter((q) => q.cat === cat);
      qs.forEach((q, i) => {
        raw.qstats[q.id] = {
          seen: 5, correct: i === 0 ? 1 : 0, wrong: i === 0 ? 4 : 5,
          lastSeen: Date.now(), lastWrong: Date.now(),
        };
      });
    }
    raw.answered = 30;
    raw.correctCount = 6;
    localStorage.setItem("roadready.v1", JSON.stringify(raw));
    return cats;
  });
}

async function reload(page) {
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
  await dismissOnboarding(page);
}

test("scenario 1: a fresh learner sees honest status and explicit completion criteria", async ({ page }) => {
  const errors = await freshApp(page);
  await expect(page.locator("#readinessPanel")).toBeVisible();
  await expect(page.locator("#rpBand")).toContainText("Not Started");
  await expect(page.locator("#rpList .rp-drill")).toHaveCount(0);

  await page.locator("#rpCriteria summary").click();
  await expect(page.locator("#rpCriteriaList")).toContainText("answer a few questions");
  await expect(page.locator("#rpCriteriaList")).toContainText("Study-progress bands");
  await expect(page.locator("#rpCriteriaDisclaimer")).toContainText("not a pass prediction");
  await expect(page.locator("#rpCriteriaDisclaimer")).toContainText("practical driving");
  expect(errors).toEqual([]);
});

test("scenario 2: a named weak area opens a real drill that changes progress", async ({ page }) => {
  const errors = await freshApp(page);
  await seedWeakAreas(page);
  await reload(page);

  const drill = page.locator("#rpList .rp-drill").first();
  await expect(drill).toBeVisible();
  const topic = await drill.getAttribute("data-topic");
  expect(topic).toBeTruthy();
  const before = Number(await page.locator("#stAnswered").textContent());

  await drill.click();
  await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  const cats = await page.evaluate(() => session.questions.map((q) => q.cat));
  expect(cats.length).toBeGreaterThan(0);
  expect(new Set(cats)).toEqual(new Set([topic]));

  await page.locator("#choices .choice").first().click();
  await expect(page.locator("#feedback")).toBeVisible();
  await page.locator("#btnNext").click();
  await page.locator("#btnQuit").click();
  await expect(page.locator("#view-results")).toHaveClass(/active/);
  await page.locator("#btnHomeR").click();

  await expect(page.locator("#readinessPanel")).toBeVisible();
  const after = Number(await page.locator("#stAnswered").textContent());
  expect(after).toBe(before + 1);
  expect(errors).toEqual([]);
});

test("scenario 3: reload preserves progress, the weak-area action and the criteria", async ({ page }) => {
  // Seeded setup plus a full boot is slower on WebKit than the shared timeout.
  test.setTimeout(180_000);
  const errors = await freshApp(page);
  await seedWeakAreas(page);
  await reload(page);

  const bandBefore = (await page.locator("#rpBand").textContent()).trim();
  const criteriaBefore = (await page.locator("#rpCriteriaList").textContent()).trim();
  // Two seeded topics have identical mastery, so their display order may swap
  // across boots. Compare the set, not the first row.
  const topicsBefore = await page.locator("#rpList .rp-drill").evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-topic")).sort());
  const answeredBefore = Number(await page.locator("#stAnswered").textContent());
  expect(answeredBefore).toBe(30);
  expect(topicsBefore.length).toBeGreaterThan(0);

  await reload(page);
  expect((await page.locator("#rpBand").textContent()).trim()).toBe(bandBefore);
  const topicsAfter = await page.locator("#rpList .rp-drill").evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-topic")).sort());
  expect(topicsAfter).toEqual(topicsBefore);
  await expect(page.locator("#stAnswered")).toHaveText(String(answeredBefore));
  const criteriaAfter = (await page.locator("#rpCriteriaList").textContent()).trim();
  expect(criteriaAfter).toBe(criteriaBefore); // same measured state after reload
  expect(criteriaAfter).toContain("needing attention");
  expect(criteriaAfter).toContain("none recorded yet");
  await expect(page.locator("#rpCriteriaDisclaimer")).toContainText("study heuristic");
  expect(errors).toEqual([]);
});
