/* Road Ready E2E — core user journeys on desktop and mobile projects. */
import { test, expect } from "@playwright/test";

async function freshApp(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#app")).toBeVisible();  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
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

test.describe("onboarding", () => {
  test("first run shows onboarding, skip lands on home", async ({ page }) => {
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    await page.click("#obSkip");
    await expect(page.locator("#onboarding")).toBeHidden();
    await expect(page.locator("#view-home")).toHaveClass(/active/);
    // second load: no onboarding
    await page.reload();
    await expect(page.locator("#onboarding")).toBeHidden();
  });

  test("first run is a modal layer: focus starts inside and skip returns focus home", async ({ page }) => {
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    await expect(page.locator("#onboarding")).toHaveAttribute("role", "dialog");
    // The home screen behind the card must be out of both the tab order and
    // the accessibility tree — it is dimmed, not usable.
    await expect.poll(() => page.evaluate(() => document.getElementById("app").inert)).toBe(true);
    await expect(page.locator("#app")).toHaveAttribute("aria-hidden", "true");
    const start = await page.evaluate(() => ({
      tag: document.activeElement.tagName,
      inside: !!document.activeElement.closest("#onboarding"),
    }));
    expect(start).toEqual({ tag: "H1", inside: true });

    // Advancing moves focus to the next step's heading, not to a hidden one.
    await page.click("#obNext");
    const next = await page.evaluate(() => ({
      inside: !!document.activeElement.closest("#onboarding"),
      step: document.activeElement.closest(".ob-step")?.dataset.step,
    }));
    expect(next.inside).toBe(true);
    expect(next.step).toBe("1");

    await page.click("#obSkip");
    await expect(page.locator("#onboarding")).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.getElementById("app").inert)).toBe(false);
    await expect(page.locator("#app")).not.toHaveAttribute("aria-hidden", "true");
    await expect.poll(() => page.evaluate(() => document.activeElement.id)).toBe("greeting");
  });

  test("hazard row follows the chosen jurisdiction", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message)));
    // Great Britain: hazard perception is a scored section, never "bonus".
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    await page.locator("#obStatePack").selectOption("UK");
    await page.locator("#obNext").click();
    await page.locator("#obNext").click();
    await expect(page.locator('.ob-step[data-step="2"]')).toHaveClass(/on/);
    await expect(page.locator("#obHazardDesc")).toContainText(/scored section.*14 clips.*44\/75/);
    // Default U.S. pack: honestly bonus training.
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    await page.locator("#obNext").click();
    await page.locator("#obNext").click();
    await expect(page.locator('.ob-step[data-step="2"]')).toHaveClass(/on/);
    await expect(page.locator("#obHazardDesc")).toContainText(/Bonus training beyond the written exam/);
    expect(errors).toEqual([]);
  });

  test("no sideways scroll inside the layer on a narrow phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    // The card sizes against the padded content box, not the viewport, so the
    // fixed layer never gains a horizontal scrollbar. Regression: a vw width
    // ignored the layer's 18px padding and left ~14px of scrollable overflow.
    for (let step = 0; step < 6; step++) {
      const m = await page.evaluate(() => {
        const ob = document.getElementById("onboarding");
        return { client: ob.clientWidth, scroll: ob.scrollWidth };
      });
      expect(m.scroll).toBeLessThanOrEqual(m.client);
      if (step < 5) await page.click("#obNext");
    }
  });

  test("the blocker question pays off with the matching feature", async ({ page }) => {
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    await page.locator("#obNext").click();
    await expect(page.locator('.ob-step[data-step="1"]')).toHaveClass(/on/);
    await expect(page.locator("#obPayoff")).toBeHidden();
    await page.locator('#obBlockers .ob-blocker[data-blocker="signs"]').click();
    await expect(page.locator('#obBlockers .ob-blocker[data-blocker="signs"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#obPayoff")).toBeVisible();
    await expect(page.locator("#obPayoffText")).toContainText("Sign flashcards");
    await expect(page.locator("#obPayoffArt svg")).toHaveCount(1);
    await page.locator('#obBlockers .ob-blocker[data-blocker="mistakes"]').click();
    await expect(page.locator("#obPayoffText")).toContainText("Weaknesses");
    // The choice is remembered so the home plan can lead with it.
    await page.locator("#obSkip").click();
    const blocker = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).onboarding.blocker);
    expect(blocker).toBe("mistakes");
  });

  test("the reminder ask comes late in onboarding and stores the choice", async ({ page }) => {
    await freshApp(page);
    await expect(page.locator("#onboarding")).toBeVisible();
    for (let i = 0; i < 4; i++) await page.locator("#obNext").click();
    await expect(page.locator('.ob-step[data-step="4"]')).toHaveClass(/on/);
    await page.locator("#obReminderOn").click();
    await expect(page.locator("#obReminderOn")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#obReminderTime").fill("19:30");
    await page.locator("#obNext").click();
    await page.locator("#obNext").click();
    await expect(page.locator("#onboarding")).toBeHidden();
    const rem = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).settings.reminder);
    expect(rem.enabled).toBe(true);
    expect(rem.time).toBe("19:30");
  });
});

test.describe("quick-start baseline", () => {
  test("the blocker named in onboarding shapes the starter plan", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("roadready.v1"));
      s.onboarding = { blocker: "signs" };
      localStorage.setItem("roadready.v1", JSON.stringify(s));
    });
    await page.reload();
    await expect(page.locator("#planTitle")).toContainText("starting level");
    await expect(page.locator("#planWhy")).toContainText("sign flashcards");
  });

  test("fresh learners get a starting check that seeds the plan", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await expect(page.locator("#planTitle")).toContainText("starting level");
    await page.click("#btnPlanAction");
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    await expect(page.locator("#qCounter")).toContainText("Q 1/8");
    // answering lands feedback and advances — the baseline is real practice
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
  });
});

test.describe("practice flow", () => {
  test("empty sets are visibly unavailable and the daily set does not claim a test date it lacks", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="practice"]').click();

    const today = page.locator("#setupList .setup-row", { hasText: "Today's Set" });
    await expect(today).toContainText(/\d+ questions — set a test date for a dated plan/);
    await expect(today).not.toContainText("sized to your test date");

    // Nothing flagged on a fresh install: the row must not look tappable and
    // then do nothing.
    const flagged = page.locator("#setupList .setup-row", { hasText: "Flagged Questions" });
    await expect(flagged).toBeDisabled();
    await expect(flagged.locator(".chev")).toHaveCount(0);
  });

  test("question actions sit on one row of thumb-sized targets", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);

    /* Polled rather than sampled once: the view fades in with a 5px offset, so
       two boxes measured a few frames apart could disagree on y and fail a
       layout assertion that is in fact true. */
    await expect.poll(async () => {
      const flag = await page.locator("#btnFlag").boundingBox();
      const report = await page.locator("#btnReport").boundingBox();
      if (!flag || !report) return -1;
      const minHeight = Math.min(flag.height, report.height);
      const rowDelta = Math.abs(flag.y - report.y);
      return minHeight >= 44 && rowDelta < 2 ? 1 : 0;
    }).toBe(1);
  });

  test("answer a question, see feedback, finish session", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);

    // start a topic practice from the home topic grid (first card)
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    await expect(page.locator(".choice")).toHaveCount(4);

    // answer with keyboard: press 1
    const before = await page.locator("#qCounter").textContent();
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
    await page.click("#btnNext");
    const after = await page.locator("#qCounter").textContent();
    expect(after).not.toBe(before);

    // stats updated
    await page.click("#btnQuit");
    await page.locator("#btnHomeR").click(); // back to home via results
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    const answered = Number(await page.locator("#ssAnswered").textContent());
    expect(answered).toBeGreaterThanOrEqual(1);
  });

  test("the chosen wrong answer is marked even when the tap does not focus it", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator(".choice")).toHaveCount(4);

    // dispatchEvent fires the click handler without moving focus, which is how
    // iOS Safari delivers a tap on a <button>. Relying on document.activeElement
    // left the chosen answer unmarked on exactly the phone-sized device.
    const wrong = await page.evaluate(() => {
      const text = document.getElementById("qText").textContent.trim();
      const q = QUESTIONS.find((x) => x.q.trim() === text);
      const correct = q.choices[q.a];
      const labels = [...document.querySelectorAll("#choices .choice-text")].map((e) => e.textContent);
      return { disp: labels.findIndex((t) => t !== correct), correct };
    });
    expect(wrong.disp).toBeGreaterThanOrEqual(0);
    await page.locator("#choices .choice").nth(wrong.disp).dispatchEvent("click");
    await expect(page.locator("#feedback")).toBeVisible();
    await expect(page.locator("#feedback")).toContainText("Not quite");
    const marked = page.locator("#choices .choice.wrong");
    await expect(marked).toHaveCount(1);
    await expect(marked.locator(".choice-text")).not.toHaveText(wrong.correct);
  });

  test("ending early counts the promised set, not the repair questions appended to it", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    const total = Number((await page.locator("#qCounter").textContent()).match(/\/\s*(\d+)/)[1]);
    expect(total).toBeGreaterThan(3);

    // Two misses each append a repair question, so the queue grows past the set.
    for (let n = 0; n < 2; n++) {
      const disp = await page.evaluate(() => {
        const text = document.getElementById("qText").textContent.trim();
        const q = QUESTIONS.find((x) => x.q.trim() === text);
        const correct = q.choices[q.a];
        return [...document.querySelectorAll("#choices .choice-text")]
          .findIndex((e) => e.textContent !== correct);
      });
      expect(disp).toBeGreaterThanOrEqual(0);
      await page.locator("#choices .choice").nth(disp).click();
      await expect(page.locator("#feedback")).toBeVisible();
      await page.locator("#btnNext").click();
    }
    const queued = Number((await page.locator("#qCounter").textContent()).split("/")[1]);
    expect(queued).toBeGreaterThan(total); // the repair questions really were appended

    await page.locator("#btnQuit").click();
    await expect(page.locator("#view-results")).toHaveClass(/active/);
    const left = total - 2;
    await expect(page.locator("#sessionSummary"))
      .toContainText(`${left} question${left === 1 ? " was" : "s were"} not attempted`);
  });

  test("report a question issue, review it, withdraw it", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);

    // file a report from the quiz card
    await page.click("#btnReport");
    await expect(page.locator("#reportPane")).toBeVisible();
    await page.locator("#repKind").selectOption("typo");
    await page.locator("#repNote").fill("e2e probe note");
    await page.click("#btnReportSave");
    await expect(page.locator("#reportPane")).toBeHidden();
    await expect(page.locator("#btnReport")).toContainText("Reported");
    const count = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("roadready.v1")).issueReports || {}).length);
    expect(count).toBe(1);

    // visible in the Weakness Centre with a working withdraw
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
    await page.click("#btnQuit");
    await page.locator("#btnHomeR").click();
    await page.locator("#qaReview").click();
    await expect(page.locator("#view-review")).toHaveClass(/active/);
    await expect(page.locator("#reportedIssues")).toBeVisible();
    await expect(page.locator("#reportedIssues")).toContainText("e2e probe note");
    await page.locator("#reportedIssues button", { hasText: "Withdraw" }).click();
    await expect(page.locator("#reportedIssues")).toHaveCount(0);
  });

  test("keyboard shortcuts never hijack typing in the report note or a focused source link", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    await expect(page.locator(".choice")).toHaveCount(4);

    // Typing shortcut letters/digits in the report textarea must stay in the
    // textarea: 'r'/'f' must not reopen/toggle the report controls and '1'
    // must not answer the question behind the open pane.
    const counterBefore = (await page.locator("#qCounter").textContent()).trim();
    await page.click("#btnReport");
    await expect(page.locator("#reportPane")).toBeVisible();
    await page.locator("#repNote").focus();
    await expect.poll(() => page.evaluate(() => document.activeElement.id)).toBe("repNote");
    await page.keyboard.type("r f 1");
    await expect(page.locator("#repNote")).toHaveValue("r f 1");
    await expect(page.locator("#reportPane")).toBeVisible();
    expect((await page.locator("#qCounter").textContent()).trim()).toBe(counterBefore);

    // Close the pane via its button (Escape is a quiz shortcut and is ignored
    // while a field owns focus), then answer so the citation link appears.
    await page.click("#btnReportCancel");
    await expect(page.locator("#reportPane")).toBeHidden();
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
    await expect(page.locator("#fbSource")).toBeVisible();

    // Enter on the focused citation link belongs to the link, not the quiz's
    // "next question" shortcut. A composite-source citation is an href-less
    // <a> that the browser will not focus, so give it a real href first: focus
    // must genuinely land on the link for the guard's "focused link owns Enter"
    // branch to be under test. Close any tab it opens to stay on this page.
    page.on("popup", (p) => p.close());
    await page.evaluate(() => document.getElementById("fbSource").setAttribute("href", "about:blank"));
    await page.locator("#fbSource").focus();
    await expect.poll(() => page.evaluate(() => document.activeElement.id)).toBe("fbSource");
    const counterAnswered = (await page.locator("#qCounter").textContent()).trim();
    await page.keyboard.press("Enter");
    expect((await page.locator("#qCounter").textContent()).trim()).toBe(counterAnswered);
    await expect(page.locator("#feedback")).toBeVisible();
  });

  test("XP accrues and persists across reloads", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    await expect(page.locator(".choice")).toHaveCount(4);
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
    await expect.poll(() => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("roadready.v1")); return s ? s.xp : 0; })).toBeGreaterThan(0);
    const xpText = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).xp);
    await page.reload();
    const xpAfter = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).xp);
    expect(xpAfter).toBe(xpText);
  });
});

test.describe("session delta", () => {
  test("shows what the last session changed on the results summary and the Today Plan", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    // 15 of the 625 universal questions seen = 2.4% coverage (rounds to 2%).
    // One more unseen answer moves coverage to 16/625 = 2.56% (rounds to 3%).
    await page.evaluate(() => {
      const key = "roadready.v1";
      const s = JSON.parse(localStorage.getItem(key) || "{}");
      s.v = 2;
      s.qstats = {};
      QUESTIONS.filter((q) => !q.jurisdiction && q.cat !== "signs").slice(0, 15).forEach((q) => {
        s.qstats[q.id] = { seen: 1, correct: 1, wrong: 0, lastSeen: Date.now() };
      });
      localStorage.setItem(key, JSON.stringify(s));
    });
    await page.reload();
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    const disp = await page.evaluate(() => {
      const text = document.getElementById("qText").textContent.trim();
      const q = QUESTIONS.find((x) => x.q.trim() === text);
      const correct = q.choices[q.a];
      return [...document.querySelectorAll("#choices .choice-text")]
        .findIndex((e) => e.textContent === correct);
    });
    expect(disp).toBeGreaterThanOrEqual(0);
    await page.locator("#choices .choice").nth(disp).click();
    await expect(page.locator("#feedback")).toBeVisible();
    await page.locator("#btnNext").click();
    await page.locator("#btnQuit").click();
    await expect(page.locator("#view-results")).toHaveClass(/active/);
    await expect(page.locator("#sessionSummary")).toContainText("Coverage +1%");
    await page.locator("#btnHomeR").click();
    await expect(page.locator("#view-home")).toHaveClass(/active/);
    await expect(page.locator("#planChanged")).toBeVisible();
    await expect(page.locator("#planChanged")).toContainText("Since your last session: Coverage 2% → 3%");
  });
});

test.describe("weak spots", () => {
  test("a weak topic row starts practice for that topic", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem("roadready.v1") || "{}");
      raw.v = 2;
      raw.qstats = {};
      const qs = QUESTIONS.filter((q) => q.cat === "signs").slice(0, 4);
      for (const q of qs) raw.qstats[q.id] = { seen: 2, correct: 0, wrong: 2 };
      localStorage.setItem("roadready.v1", JSON.stringify(raw));
    });
    await page.reload();
    await dismissOnboarding(page);
    const row = page.locator("#weakList .weak-row").first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
  });

  test("practice setup uses plain copy", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="practice"]').click();
    await expect(page.locator("#setupSub")).toHaveText("Pick a topic, or start a mixed set.");
  });
});

test.describe("reported issue dates", () => {
  // A report filed at 19:30 in Los Angeles is already the next day in UTC.
  test.use({ timezoneId: "America/Los_Angeles" });

  test("shows the local day a report was filed, not the UTC day", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.evaluate(() => {
      const key = "roadready.v1";
      const s = JSON.parse(localStorage.getItem(key) || "{}");
      s.v = 2;
      s.issueReports = {
        [QUESTIONS[0].id]: { kind: "typo", note: "late evening report", at: Date.UTC(2026, 0, 2, 3, 30) },
      };
      localStorage.setItem(key, JSON.stringify(s));
    });
    await page.reload();
    await dismissOnboarding(page);
    await page.locator("#qaReview").click();
    await expect(page.locator("#view-review")).toHaveClass(/active/);
    const card = page.locator("#reportedIssues");
    await expect(card).toBeVisible();
    await expect(card).toContainText("late evening report");
    await expect(card).toContainText("(2026-01-01)");
    await expect(card).not.toContainText("(2026-01-02)");
  });
});

test.describe("mock exam", () => {
  test("quick check runs timed, submits, shows results", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="exam"]').click();
    await page.locator('.setup-row:has-text("Quick Check")').click();

    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    await expect(page.locator("#qTimer")).toBeVisible();
    // The timer starts at the exam's 10-minute limit and counts down from the
    // moment the session begins; a slow reader (busy CI, emulated device) can
    // legitimately observe it a few seconds in. Assert the limit, not one tick.
    await expect(page.locator("#qTimer")).toHaveText(/^\s*9:\d{2}\s*$/);

    // answer all 10 by mashing "1" — auto-advance in exam mode. Pace each key
    // on the observable state, not a fixed sleep: answering either bumps the
    // counter (next question) or lands on results (final question).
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
    await expect(page.locator("#resultScore")).toContainText("%");
  });
});

test.describe("flashcards & settings", () => {
  test("flashcard flip + know-it tracking", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="flashcards"]').click();
    const counter = await page.locator("#fcCounter").textContent();
    expect(counter).toMatch(/1 \/ \d+/);
    // Deck controls sit next to the card and are tapped mid-drill: they must be
    // thumb-sized, not the 28px a bare .pill produces.
    for (const id of ["#btnFcShuffle", "#btnFcReset"]) {
      const box = await page.locator(id).boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(40);
    }
    // Both faces are laid out for the 3D flip; only the visible one may be
    // exposed, or a screen reader hears the answer before the card is turned.
    await expect(page.locator(".fc-back")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("#flashcard")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#flashcard").click(); // flip
    await expect(page.locator(".fc-back")).toHaveAttribute("aria-hidden", "false");
    await expect(page.locator(".fc-front")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("#flashcard")).toHaveAttribute("aria-expanded", "true");
    await page.locator("#btnFcYes").click();  // mark known → advances
    const counter2 = await page.locator("#fcCounter").textContent();
    expect(counter2).toMatch(/^2 \//);
  });

  test("state pack exposes official sources in guide and dedicated practice", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selStatePack").selectOption("CA");
    // Wait for the persisted setting the guide/practice views read from, rather
    // than a fixed settle delay.
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).settings.statePack)).toBe("CA");

    await page.locator('#bottomNav button[data-nav="guide"]').click();
    const guideSource = page.locator("#stateFacts .state-source");
    await expect(guideSource).toBeVisible();
    await expect(guideSource).toHaveAttribute("href", /dmv\.ca\.gov/);
    await expect(page.locator("#stateFacts .state-note")).not.toContainText("undefined");

    await page.locator('#bottomNav button[data-nav="practice"]').click();
    const stateDrill = page.locator('.setup-row:has-text("California (DMV) · State Rules")');
    await expect(stateDrill).toBeVisible();
    await stateDrill.click();
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
    await expect(page.locator("#fbSource")).toBeVisible();
    await expect(page.locator("#fbSource")).toHaveAttribute("href", /dmv\.ca\.gov/);
  });

  test("GB pack uses native theory-test and Highway Code wording", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);

    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selStatePack").selectOption("UK");

    await page.locator('#bottomNav button[data-nav="guide"]').click();
    await expect(page.locator("#stateFacts .state-source")).toContainText("The Highway Code");
    await expect(page.locator("#stateFacts .state-source")).not.toContainText("handbook");
    await expect(page.locator("#guideUs")).toBeHidden();
    await expect(page.locator("#guideGb")).toBeVisible();

    await page.locator('#bottomNav button[data-nav="practice"]').click();
    await expect(page.locator("#setupSub")).not.toContainText("DMV");
    const gbDrill = page.locator('.setup-row:has-text("Highway Code Rules")');
    await expect(gbDrill).toBeVisible();
    await expect(gbDrill).not.toContainText("State Rules");
  });

  test("test date builds a persistent daily plan", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#btnPlanDate").click();
    await expect(page.locator("#view-settings")).toHaveClass(/active/);
    const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    await page.locator("#inpTestDate").fill(future);
    await page.locator("#inpTestDate").dispatchEvent("change");
    await page.locator('#bottomNav button[data-nav="home"]').click();
    await expect(page.locator("#planTitle")).toContainText("Test in");
    await expect(page.locator("#planMeta")).toContainText("/day");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).settings.testDate);
    expect(saved).toBe(future);
  });

  test("progress keeps research collapsed and settings on a separate screen", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await expect(page.locator("details.advanced-research")).not.toHaveAttribute("open", "");
    await expect(page.locator("#view-settings")).not.toHaveClass(/active/);
    await page.locator("#btnOpenSettings").click();
    await expect(page.locator("#view-settings")).toHaveClass(/active/);
    await expect(page.locator("#selStatePack")).toBeVisible();
    await page.locator("#btnSettingsDone").click();
    await expect(page.locator("#view-stats")).toHaveClass(/active/);
  });

  test("export produces a downloadable backup file", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#btnExport").click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^road-ready-progress-\d{4}-\d{2}-\d{2}\.json$/);
    const path = await download.path();
    const fs = await import("node:fs");
    const bundle = JSON.parse(fs.readFileSync(path, "utf8"));
    expect(bundle.app).toBe("road-ready");
    expect(bundle.state).toBeTruthy();
  });

  test("progress share copies a plain-text instructor summary", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message)));
    await freshApp(page);
    await dismissOnboarding(page);
    // seed one answered question so the summary has measured values
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await page.keyboard.press("1");
    // Wait until the answer is persisted: the share summary and the exported
    // backup below read this value, so a fixed sleep could race the write.
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).answered || 0)).toBeGreaterThan(0);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await expect(page.locator("#btnShareProgress")).toBeVisible();
    // capture instead of touching the real clipboard: permissions vary by
    // browser project, but the app's writeText call is what matters here
    await page.evaluate(() => {
      window.__shared = null;
      const c = navigator.clipboard;
      if (c) c.writeText = (t) => { window.__shared = t; return Promise.resolve(); };
    });
    await page.locator("#btnShareProgress").click();
    await expect.poll(() => page.evaluate(() => window.__shared)).not.toBeNull();
    const shared = await page.evaluate(() => String(window.__shared || ""));
    expect(shared).toContain("Road Ready — progress summary");
    expect(shared).toContain("Questions answered: 1");
    expect(shared).toContain("study heuristic, not a predicted pass probability");
    expect(shared).not.toContain("<");
    expect(errors).toEqual([]);
  });

  test("import restores a backup round-trip", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    // seed progress
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await page.keyboard.press("1");
    // Wait until the answer is persisted: the share summary and the exported
    // backup below read this value, so a fixed sleep could race the write.
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).answered || 0)).toBeGreaterThan(0);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();

    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#btnExport").click()]);
    const path = await download.path();

    // wipe, then import the backup
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    page.once("dialog", (d) => d.accept());
    await page.locator("#fileImport").setInputFiles(path);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).answered)).toBeGreaterThan(0);
  });

  test("imported text cannot become persistent markup", async ({ page }, testInfo) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();

    const fs = await import("node:fs");
    const path = testInfo.outputPath("malicious-backup.json");
    const marker = '<img data-xss="1" src=x onerror="document.body.dataset.pwned=1">';
    fs.writeFileSync(path, JSON.stringify({
      app: "road-ready",
      schema: 2,
      exportedAt: new Date().toISOString(),
      state: {
        v: 2,
        exams: [{ date: Date.now(), label: marker, pct: 0.5, correct: 5, total: 10, pass: false }],
        practical: { log: [{
          date: Date.now(), minutes: 20, conditions: ["dry", marker], roadTypes: ["urban", marker],
          skills: {}, notes: marker,
        }] },
        settings: { statePack: "generic", theme: "dark" },
      },
    }));

    page.once("dialog", (d) => d.accept());
    await page.locator("#fileImport").setInputFiles(path);
    await expect(page.locator("#historyList")).toContainText("<img");
    await expect(page.locator('#historyList img[data-xss="1"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.dataset.pwned || "")).toBe("");
  });
});

test.describe("PWA / offline", () => {
  test("manifest + service worker active; app reloads offline", async ({ page, context, browserName }) => {
    await page.goto("/");
    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveAttribute("href", "manifest.webmanifest");
    const res = await page.request.get("manifest.webmanifest");
    expect(res.ok()).toBe(true);

    await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 15_000 }).catch(() => {});
    const swActive = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      const reg = await navigator.serviceWorker.getRegistration();
      return !!(reg && (reg.active || reg.installing || reg.waiting));
    });
    expect(swActive).toBe(true);

    // WebKit in Playwright can't complete an offline reload reliably; the
    // offline-navigation guarantee is covered by the Chromium projects.
    if (browserName === "webkit") return;

    // Poll the precache itself rather than guessing a duration: the reload is
    // only safe offline once the SW has stored the lazy UK pack too.
    await expect.poll(() => page.evaluate(async () => {
      if (!window.caches) return false;
      return !!(await window.caches.match("js/packs/uk.js"));
    }), { timeout: 15000 }).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#app")).toBeVisible();    await expect(page.locator("html")).toHaveAttribute("data-app-ready", "1");
    await expect(page.locator(".brand-name")).toContainText("Road");
    await context.setOffline(false);
  });
});

test.describe("official simulation", () => {
  test("generic users see the unlock hint instead of an official row", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="exam"]').click();
    await expect(page.locator("#setupList .setup-row", { hasText: "Official Simulation" })).toHaveCount(0);
    await expect(page.locator("#setupList .setting-note")).toContainText("Pick your state");
  });

  test("an unmeetable official blueprint falls back to a clearly non-official practice preview", async ({ page }) => {
    // Seed an insufficient official bank without touching production code: ask
    // the DVSA blueprint for more questions than any bank can supply. The app
    // must then offer — and run — a labelled practice preview, never an
    // official sitting, when the learner taps the row.
    await page.route("**/js/exam-blueprints.js", async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      await route.fulfill({
        response,
        body: `${body}\nglobalThis.RoadReadyBlueprints.EXAM_BLUEPRINTS.UK.questionCount = 9999;`,
      });
    });

    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selStatePack").selectOption("UK");
    await page.locator('#bottomNav button[data-nav="exam"]').click();

    // With the blueprint unmeetable, the row is the practice preview, not the
    // "50 questions / 43/50" official simulation. The GB bank loads lazily.
    const preview = page.locator("#setupList .setup-row", { hasText: "practice preview" });
    await expect(preview).toBeVisible({ timeout: 15000 });
    await expect(preview).toContainText("not scored as an official test");
    await preview.click();

    await expect(page.locator("#toasts")).toContainText("Practice preview");
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);

    // Observable proof the session is the non-official preview, not a real
    // DVSA sitting: no exam timer, "End" (practice) rather than "Submit", and
    // the practice-only Skip control. (No resume snapshot is written: the
    // preview's full-bank queue exceeds the snapshot's 500-question cap.)
    await expect(page.locator("#qTimer")).toBeHidden();
    await expect(page.locator("#btnQuit")).toHaveText("End");
    await expect(page.locator("#btnSkip")).toBeVisible();
  });

  test("CA selection locks the sim to the real blueprint and grades at the end", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selStatePack").selectOption("CA");
    await page.locator('#bottomNav button[data-nav="exam"]').click();

    const official = page.locator("#setupList .setup-row", { hasText: "California DMV-format simulation" });
    await expect(official).toContainText("46 questions");
    await expect(official).toContainText("38/46");
    await expect(official).toContainText("feedback at end");

    await official.click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    await expect(page.locator("#qTimer")).toBeVisible();
    // The 46-minute blueprint limit counts down from session start; a slow
    // reader can legitimately observe it several seconds in. Assert the limit.
    await expect(page.locator("#qTimer")).toHaveText(/^\s*45:\d{2}\s*$/);

    // submit immediately: unanswered questions count wrong → fails the official bar
    page.once("dialog", (d) => d.accept());
    await page.locator("#btnQuit").click();
    await expect(page.locator("#view-results")).toHaveClass(/active/);
    await expect(page.locator("#resultTitle")).toHaveText("Not yet");
    await expect(page.locator("#resultSub")).toContainText("requires 38 of 46");

    // recorded in history as the official attempt
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await expect(page.locator("#historyList")).toContainText("California DMV-format simulation");
  });

  test("GB selection unlocks a full 50-question DVSA-format simulation", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selStatePack").selectOption("UK");
    await page.locator('#bottomNav button[data-nav="exam"]').click();

    const official = page.locator("#setupList .setup-row", { hasText: "DVSA-format simulation" });
    await expect(official).toContainText("50 questions");
    await expect(official).toContainText("43/50");
    await expect(official).toContainText("57-min limit");
    await expect(page.locator("#setupList .setup-row", { hasText: "practice preview" })).toHaveCount(0);

    await official.click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);
    // The 57-minute DVSA limit counts down from session start; a slow reader
    // can legitimately observe it several seconds in. Assert the limit.
    await expect(page.locator("#qTimer")).toHaveText(/^\s*56:\d{2}\s*$/);
    await expect(page.locator("#qCounter")).toContainText("/50");
  });

  test("GB simulation embeds one adjacent DVSA case-study triple", async ({ page }) => {
    // Budget, not leniency: this test walks all 50 DVSA questions (~1s each
    // action round-trip plus the lazy UK-pack load), so the 45s default is a
    // coin flip on slower runners. Assertions below are unchanged.
    test.slow();
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selStatePack").selectOption("UK");
    await page.locator('#bottomNav button[data-nav="exam"]').click();
    // State-driven gate: the GB bank loads lazily, so the row can appear with
    // the previous (generic) bank still active. Wait for the published count
    // before starting — an early click diverts into a non-official preview.
    const official = page.locator("#setupList .setup-row", { hasText: "DVSA-format simulation" });
    await expect(official).toContainText("50 questions", { timeout: 15000 });
    await official.click();
    await expect(page.locator("#view-quiz")).toHaveClass(/active/);

    // Walk the whole 50-question form (exam mode advances on answer), noting
    // which questions carry the shared case-study scenario card.
    const stems = [];
    for (let i = 0; i < 50; i++) {
      const visible = await page.locator("#qCase").isVisible();
      stems.push(visible ? (await page.locator("#qCase").innerText()).trim() : null);
      if (visible) {
        await expect(page.locator("#qCase")).toContainText(/case study/i);
      }
      const before = await page.locator("#qCounter").innerText();
      await page.locator("#choices .choice").first().click();
      if (i === 49) break;
      // 15s budget: on loaded CI runners the lazy UK-pack reload between exam
      // questions can exceed the default 5s; the assertion itself is unchanged.
      await expect.poll(async () => page.locator("#qCounter").innerText(), { timeout: 15000 }).not.toBe(before);
    }
    // Exactly one run of three consecutive questions shares one scenario;
    // every other question shows no scenario card.
    const runs = [];
    let run = 0;
    for (const s of stems) {
      if (s) run++;
      else { if (run) runs.push(run); run = 0; }
    }
    if (run) runs.push(run);
    expect(runs).toEqual([3]);
    const first = stems.findIndex((s) => s);
    expect(stems[first]).toBe(stems[first + 1]);
    expect(stems[first]).toBe(stems[first + 2]);
    expect(stems[first].length).toBeGreaterThan(40);
  });
});

test.describe("prospective predictions", () => {
  test("freeze → reload → attach outcome keeps the snapshot immutable", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    await page.locator("#bottomNav button[data-nav='stats']").click();
    await page.locator("details.advanced-research").locator("summary").click(); // research tools live collapsed by design
    await page.locator("#btnFreezePrediction").click();
    const frozen = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).predictions);
    expect(frozen).toHaveLength(1);
    expect(frozen[0].outcome).toBe(null);
    expect(frozen[0].readinessPct).toBeGreaterThanOrEqual(0);

    await page.reload();
    await dismissOnboarding(page);
    await page.locator("#bottomNav button[data-nav='stats']").click();
    await page.locator("details.advanced-research").locator("summary").click();
    await expect(page.locator("#outcomeList .res-pending")).toHaveText("PENDING");

    page.once("dialog", (d) => d.accept());
    await page.locator("#btnOutcomePass").click();
    const decided = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).predictions);
    expect(decided).toHaveLength(1);
    expect(decided[0].outcome.result).toBe("pass");
    expect(decided[0].readinessPct).toBe(frozen[0].readinessPct);
    expect(decided[0].predictionCreatedAt).toBe(frozen[0].predictionCreatedAt);
  });

  test("frozen prediction counts questions seen and keeps the skill ratings map", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.evaluate(() => {
      const key = "roadready.v1";
      const s = JSON.parse(localStorage.getItem(key) || "{}");
      s.v = 2;
      s.qstats = {};
      QUESTIONS.slice(0, 5).forEach((q) => {
        s.qstats[q.id] = { seen: 8, correct: 6, wrong: 2, lastSeen: Date.now() };
      });
      s.answered = 40;
      s.correctCount = 30;
      s.practical = {
        log: [{ date: Date.now(), minutes: 30, conditions: [], roadTypes: [], skills: { mirrors: "good", "roundabout-entry-lane": "ok" }, notes: "" }],
      };
      localStorage.setItem(key, JSON.stringify(s));
    });
    await page.reload();
    await dismissOnboarding(page);
    await page.locator("#bottomNav button[data-nav='stats']").click();
    await page.locator("details.advanced-research").locator("summary").click();
    await page.locator("#btnFreezePrediction").click();
    const frozen = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).predictions);
    expect(frozen).toHaveLength(1);
    expect(frozen[0].questionsSeen).toBe(5);
    expect(frozen[0].coveragePct).toBe(1);
    expect(frozen[0].skillsRated).toEqual({ mirrors: "good", "roundabout-entry-lane": "ok" });
  });
});

test.describe("practical drive log", () => {
  test("log a session → separate practical progress + one next skill → persist reload", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator("#qaPractical").click();
    await expect(page.locator("#view-practical")).toHaveClass(/active/);
    await expect(page.locator("#drPractical")).toHaveText("no sessions yet");

    // fill the form: rate three skills; the poorest one becomes the single next skill
    await page.locator('.pl-skill-row', { hasText: "mirrors" }).locator('button[aria-label*="good"]').click();
    await page.locator('.pl-skill-row', { hasText: "roundabout entry lane" }).locator('button[aria-label*="ok"]').click();
    await page.locator('.pl-skill-row', { hasText: "lane keeping" }).locator('button[aria-label*="poor"]').click();
    await page.locator(".chip", { hasText: "dry" }).click();
    await page.locator("#btnSaveSession").click();

    // practical progress is shown separately from theory, not blended into one score
    await expect(page.locator("#drPractical")).not.toHaveText("no sessions yet");
    // single next-skill suggestion, not seven competency charts
    await expect(page.locator("#competencyList")).toHaveCount(0);
    await expect(page.locator("#nextFocus")).toContainText("lane keeping");

    // persisted
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem("roadready.v1")).practical.log);
    expect(log).toHaveLength(1);
    expect(log[0].skills.mirrors).toBe("good");
    await page.reload();
    await dismissOnboarding(page);
    await page.locator("#qaPractical").click();
    await expect(page.locator("#sessionList .pl-session")).toHaveCount(1);

    // delete works
    page.once("dialog", (d) => d.accept());
    await page.locator("#sessionList .pl-del").first().click();
    await expect(page.locator("#sessionList")).toContainText("No sessions logged yet");
  });
});

test.describe("accessibility basics", () => {
  test("skip link exists and quiz feedback is announced", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await expect(page.locator(".skip-link")).toHaveCount(1);
    await page.locator("#topicBrowser").evaluate((d) => { d.open = true; });
    await page.locator("#topicGrid .topic-card").first().click();
    const ariaLive = await page.locator("#feedback").getAttribute("aria-live");
    expect(ariaLive).toBe("assertive");
    await page.keyboard.press("1");
    await expect(page.locator("#feedback")).toBeVisible();
  });

  test("the browser theme-color follows the active theme", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    const meta = page.locator('meta[name="theme-color"]');
    await expect(meta).toHaveAttribute("content", "#0a0d12");
    await page.locator("#btnTheme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(meta).toHaveAttribute("content", "#fafafa");
    await page.locator("#btnTheme").click();
    await expect(meta).toHaveAttribute("content", "#0a0d12");
  });

  test("a toast is a raised layer: the dark theme lifts it off the page cards", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    await page.locator("#btnOpenSettings").click();
    await page.locator("#selDailyGoal").selectOption("15");
    const toast = page.locator("#toasts .toast").first();
    await expect(toast).toBeVisible();
    const style = await toast.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { bg: cs.backgroundColor, shadow: cs.boxShadow };
    });
    // --card2 in the dark theme, one step lighter than the --card page surface.
    expect(style.bg).toBe("rgb(23, 29, 39)");
    expect(style.shadow).toContain("inset");
  });

  test("earned and locked achievements say so in text, not only colour", async ({ page }) => {
    await freshApp(page);
    await dismissOnboarding(page);
    await page.evaluate(() => {
      const key = "roadready.v1";
      const raw = JSON.parse(localStorage.getItem(key) || "{}");
      raw.achievements = { "first-steps": Date.now() };
      localStorage.setItem(key, JSON.stringify(raw));
    });
    await page.reload();
    await dismissOnboarding(page);
    await page.locator('#bottomNav button[data-nav="stats"]').click();
    const earned = page.locator("#achGrid .ach.got");
    await expect(earned).toHaveCount(1);
    await expect(earned).toContainText("Earned");
    await expect(page.locator("#achGrid .ach:not(.got)").first()).toContainText("Not yet earned");
  });

  test("no console errors during a full pass through views", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await freshApp(page);
    await dismissOnboarding(page);
    // Wait for each view to actually become active rather than sleeping: that
    // is the state a render-time error would surface under. Practice and Exam
    // share the setup view.
    const viewFor = { practice: "setup", exam: "setup" };
    for (const nav of ["practice", "exam", "flashcards", "guide", "stats", "home"]) {
      await page.locator(`#bottomNav button[data-nav="${nav}"]`).click();
      await expect(page.locator(`#view-${viewFor[nav] || nav}`)).toHaveClass(/active/);
    }
    expect(errors).toEqual([]);
  });
});
