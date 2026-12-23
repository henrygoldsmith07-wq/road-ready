/* Road Ready — stats, progress & calibration UI.
 *
 * Extracted from app.js: the Progress screen (stat strip, progress
 * statements, XP/achievements, mastery rows, exam history), the internal
 * learning-evidence report, and the official-test prediction/calibration
 * block. All learning logic stays in js/core.js, js/coach.js, js/mastery.js
 * and js/evidence.js — this file renders and wires only.
 *
 * Classic-script module: dependencies arrive via RoadReadyStatsUI.init(ctx).
 */
"use strict";

(function () {
  let ctx = null;

  /** @returns {any} element by id — vanilla app, DOM types vary per caller */
  function $(id) { return document.getElementById(id); }
  function on(el, ev, fn) { el.addEventListener(ev, fn); }

  /**
   * Progress led by the six things that matter: syllabus coverage, mastery,
   * retention, mock performance, hazard skill, recurring misconceptions — as
   * plain statements. The headline study-progress score stays, clearly
   * labelled a heuristic, but no vanity percentage leads the screen.
   */
  function renderProgressSummary() {
    const host = $("progressSummary");
    if (!host) return;
    const { Core, Coach, Mastery, getState, getBank, hazardCategories } = ctx;
    const state = getState();
    const bank = getBank();
    const rows = Mastery ? Mastery.conceptMap(bank, state.qstats, state.misconceptions, Date.now()) : [];
    const summary = Mastery ? Mastery.masterySummary(rows) : null;
    const activeMis = Coach.activeMisconceptions(state.misconceptions).length;
    const lines = [];
    if (summary) {
      const covered = Math.round(summary.covered * 100);
      lines.push(covered >= 95 ? "Most concepts are covered." : `${summary.counts.unseen} concept${summary.counts.unseen === 1 ? " is" : "s are"} still untested.`);
      const weak = summary.counts.learning + summary.counts.seen;
      // "No weak concepts" directly above "1 misconception remains" reads as a
      // contradiction; the misconception is the weak concept. Say "other".
      lines.push(weak ? `${weak} important concept${weak === 1 ? " is" : "s are"} still weak.` : activeMis ? "No other weak concepts outstanding." : "No weak concepts outstanding.");
    }
    const recentMocks = state.exams.slice(-3);
    if (recentMocks.length) {
      // Mocks come in different lengths (Quick Check 10, Weak Topics 20,
      // Official Simulation 50). Raw correct counts only share a denominator
      // when every sitting had the same length; otherwise report the mean
      // percentage across the sittings — the same measure Core.mockAverage
      // uses for readiness and predictions.
      const sameLength = recentMocks.every((e) => e.total === recentMocks[0].total);
      const average = sameLength
        ? `${Math.round(recentMocks.reduce((t, e) => t + e.correct, 0) / recentMocks.length)}/${recentMocks[0].total}`
        : `${Math.round(Core.mockAverage(recentMocks) * 100)}%`;
      lines.push(`Your last ${recentMocks.length} mock${recentMocks.length === 1 ? "" : "s"} averaged ${average}.`);
    }
    lines.push(activeMis
      ? `${activeMis} recurring misconception${activeMis === 1 ? "" : "s"} remain${activeMis === 1 ? "s" : ""}.`
      : "No recurring misconceptions.");
    const hazardRows = Core.hazardCategorySkill(
      (state.hazardLog || []).map((h) => ({ scenario: h.scenario, pts: h.pts, outcome: h.band === "late" || h.band === "early" ? "late" : "window", anticipation: h.band === "instant" || h.band === "good" ? "anticipatory" : "reactive" })),
      hazardCategories,
    );
    if (hazardRows.length >= 2) {
      const best = hazardRows[hazardRows.length - 1];
      const worst = hazardRows[0];
      lines.push(`Hazard detection is strongest for ${best.category.replace(/-/g, " ")} and weakest for ${worst.category.replace(/-/g, " ")}.`);
    }
    host.replaceChildren(...lines.map((line) => {
      const p = document.createElement("p");
      p.className = "progress-statement";
      p.textContent = line;
      return p;
    }));
    host.hidden = lines.length === 0;
  }

  /**
   * Answer-history graph for Progress. Derived only from the daily answer
   * counts the app already stores — it measures habit, not correctness — and
   * every bar is backed by an accessible label and an exact-value table.
   */
  function renderStudyActivity() {
    const host = $("activityChart");
    if (!host) return;
    const { Core, getState, todayStr } = ctx;
    const activity = Core.studyActivity(getState().daily, todayStr());
    const summary = $("activitySummary");
    const empty = $("activityEmpty");
    const table = $("activityTable");
    summary.textContent = activity.total
      ? `${activity.total} answers across ${activity.activeDays} active day${activity.activeDays === 1 ? "" : "s"} in the last ${activity.windowDays} days. Busiest: ${activity.best.date} with ${activity.best.count}. This counts answers, right or wrong — accuracy is shown above.`
      : `No answers recorded in the last ${activity.windowDays} days.`;
    if (empty) empty.hidden = activity.total > 0;
    const tbody = table && table.tBodies[0];
    host.replaceChildren();
    if (tbody) tbody.replaceChildren();
    const frag = document.createDocumentFragment();
    activity.days.forEach((d, i) => {
      const col = document.createElement("div");
      col.className = "activity-day"
        + (d.count > 0 ? " has-answers" : "")
        + (i === activity.days.length - 1 ? " is-today" : "");
      col.title = `${d.date}: ${d.count} answer${d.count === 1 ? "" : "s"}`;
      const track = document.createElement("div");
      track.className = "activity-track";
      const bar = document.createElement("div");
      bar.className = "activity-bar";
      bar.style.height = d.count > 0 ? Math.max(6, Math.round(100 * d.count / activity.max)) + "%" : "2px";
      track.appendChild(bar);
      col.appendChild(track);
      frag.appendChild(col);
      if (tbody) {
        const row = document.createElement("tr");
        const dateCell = document.createElement("th");
        dateCell.scope = "row";
        dateCell.textContent = d.date;
        const countCell = document.createElement("td");
        countCell.textContent = String(d.count);
        row.append(dateCell, countCell);
        tbody.appendChild(row);
      }
    });
    host.appendChild(frag);
    host.setAttribute("aria-label", `Study activity: ${activity.total} answers across ${activity.activeDays} active days in the last ${activity.windowDays} days. Exact daily values follow in a table.`);
    $("activityStart").textContent = activity.days[0].date;
    $("activityEnd").textContent = activity.days[activity.days.length - 1].date + " (today)";
  }

  /**
   * Mock score trend. Only official-format simulations are plotted: they are
   * the one comparable set. Each point carries its own exact value in a
   * tooltip and in the screen-reader table; pass/fail is never colour-only.
   */
  function renderMockTrend() {
    const host = $("mockTrendChart");
    if (!host) return;
    const { Core, getState } = ctx;
    const trend = Core.mockTrend(getState().exams);
    const summary = $("mockTrendSummary");
    const empty = $("mockTrendEmpty");
    const table = $("mockTrendTable");
    const tbody = table && table.tBodies[0];
    host.replaceChildren();
    if (tbody) tbody.replaceChildren();

    if (!trend.shown) {
      if (summary) summary.textContent = "No official simulations yet — take one to start a score trend. Quick checks and weak-topic exams stay in Exam history.";
      if (empty) empty.hidden = false;
      host.setAttribute("aria-label", "Mock score trend: no official simulations yet.");
      const start = $("mockTrendStart"), end = $("mockTrendEnd");
      if (start) start.textContent = "";
      if (end) end.textContent = "";
      return;
    }

    const latest = trend.latest;
    const direction = trend.deltaPct === null ? ""
      : trend.deltaPct > 0 ? ` Up ${trend.deltaPct} points across the shown sittings.`
      : trend.deltaPct < 0 ? ` Down ${Math.abs(trend.deltaPct)} points across the shown sittings.`
      : " Level across the shown sittings.";
    const excluded = trend.excluded
      ? ` ${trend.excluded} other exam${trend.excluded === 1 ? "" : "s"} (quick checks, weak-topic exams, diagnostics or test-day sittings) stay in Exam history.`
      : "";
    if (summary) summary.textContent =
      `${trend.count} official simulation${trend.count === 1 ? "" : "s"} · latest ${latest.pct}% (${latest.correct}/${latest.total}) · ` +
      `best ${trend.best.pct}% · ${trend.passes} cleared their own pass bar.${direction} ` +
      `Only official-format simulations are plotted.${excluded}`;
    if (empty) empty.hidden = true;

    const frag = document.createDocumentFragment();
    trend.points.forEach((p) => {
      const d = new Date(p.date);
      const dateText = Number.isFinite(d.getTime()) ? d.toLocaleDateString() : "Unknown date";
      const col = document.createElement("div");
      col.className = "mock-point " + (p.pass ? "pass" : "fail")
        + (p === trend.points[trend.points.length - 1] ? " is-latest" : "")
        + (p === trend.best ? " is-best" : "");
      col.title = `${dateText}: ${p.label} — ${p.pct}% (${p.correct}/${p.total}), ${p.pass ? "passed" : "not yet passed"}`;
      const track = document.createElement("div");
      track.className = "mock-track";
      const bar = document.createElement("div");
      bar.className = "mock-bar";
      bar.style.height = Math.max(4, p.pct) + "%";
      track.appendChild(bar);
      col.appendChild(track);
      frag.appendChild(col);
      if (tbody) {
        const row = document.createElement("tr");
        const dateCell = document.createElement("th");
        dateCell.scope = "row";
        dateCell.textContent = dateText;
        const labelCell = document.createElement("td");
        labelCell.textContent = p.label;
        const scoreCell = document.createElement("td");
        scoreCell.textContent = `${p.pct}% (${p.correct}/${p.total})`;
        const resultCell = document.createElement("td");
        resultCell.textContent = p.pass ? "Passed" : "Not yet";
        row.append(dateCell, labelCell, scoreCell, resultCell);
        tbody.appendChild(row);
      }
    });
    host.appendChild(frag);
    host.setAttribute("aria-label", `Mock score trend: ${trend.shown} official simulation${trend.shown === 1 ? "" : "s"}, ` +
      `latest ${latest.pct}%, best ${trend.best.pct}%. Exact values follow in a table.`);
    const start = $("mockTrendStart"), end = $("mockTrendEnd");
    if (start) {
      const firstDate = new Date(trend.points[0].date);
      start.textContent = Number.isFinite(firstDate.getTime()) ? firstDate.toLocaleDateString() : "";
    }
    if (end) {
      const lastDate = new Date(trend.points[trend.points.length - 1].date);
      end.textContent = (Number.isFinite(lastDate.getTime()) ? lastDate.toLocaleDateString() : "") + " (latest)";
    }
  }

  /** The mastery rows double as the entry to the Concept Mastery Map. */
  function renderMasteryList() {
    const { Core, CATEGORIES, getState, getBank, catQ, catAccuracy, icon, openConceptMap } = ctx;
    const state = getState();
    const ml = $("masteryList");
    if (!ml) return;
    ml.innerHTML = "";
    Object.entries(CATEGORIES).forEach(([id, c]) => {
      const qs = catQ(id);
      const m = Math.round(100 * Core.topicMastery(qs, state.qstats));
      const accC = catAccuracy(id);
      const bar = document.createElement("div");
      bar.className = "bar";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.setProperty("--w", m + "%");
      fill.setAttribute("role", "progressbar");
      fill.setAttribute("aria-label", c.name + " mastery");
      fill.setAttribute("aria-valuemin", "0");
      fill.setAttribute("aria-valuemax", "100");
      fill.setAttribute("aria-valuenow", String(m));
      bar.appendChild(fill);
      const row = document.createElement("div");
      row.className = "mastery-row";
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", `${c.name} concept map`);
      const open = () => openConceptMap(id);
      on(row, "click", open);
      on(row, "keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
      });
      const name = document.createElement("span");
      name.className = "m-name";
      name.innerHTML = icon(c.icon, 15); // trusted static SVG from js/icons.js
      name.appendChild(document.createTextNode(" " + c.name));
      const val = document.createElement("span");
      val.className = "m-val";
      val.textContent = m + "%";
      if (accC !== null) {
        const acc = document.createElement("small");
        acc.textContent = " (" + Math.round(accC * 100) + "% acc)";
        val.appendChild(acc);
      }
      row.append(name, bar, val);
      ml.appendChild(row);
    });
    void getBank;
  }

  /** Instructor / parent summary: the same measured values as the statements
   *  above, rendered to plain text by Explain and copied on explicit tap
   *  only — nothing leaves the device except through the learner's own paste.
   *  Uses textContent-safe construction everywhere; the report itself is
   *  plain text, never HTML. */
  function wireShareProgress() {
    const btn = $("btnShareProgress");
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = "1";
    on(btn, "click", () => {
      const { Core, Coach, Explain, CATEGORIES, getState,
        catQ, catAccuracy, termsForPack, todayStr, toast, hazardCategories } = ctx;
      const state = getState();
      let jurisdiction = state.settings.statePack;
      try {
        const t = termsForPack(state.settings.statePack);
        if (t && t.regionLabel) jurisdiction = t.regionLabel;
      } catch { /* keep the pack id */ }
      const weak = Object.entries(CATEGORIES)
        .map(([id, c]) => ({ name: c.name, m: Core.topicMastery(catQ(id), state.qstats), acc: catAccuracy(id) }))
        .filter((t) => t.acc !== null)
        .sort((a, b) => a.m - b.m)
        .slice(0, 3)
        .map((t) => t.name);
      const hazardRows = Core.hazardCategorySkill(
        (state.hazardLog || []).map((h) => ({ scenario: h.scenario, pts: h.pts, outcome: h.band === "late" || h.band === "early" ? "late" : "window", anticipation: h.band === "instant" || h.band === "good" ? "anticipatory" : "reactive" })),
        hazardCategories,
      );
      const text = Explain.instructorSummary({
        jurisdictionLabel: jurisdiction,
        dateISO: todayStr(),
        answered: state.answered,
        accuracyPct: state.answered ? 100 * state.correctCount / state.answered : null,
        streakDays: state.streak.count,
        recentMocks: state.exams.slice(-3).map((e) => ({ correct: e.correct, total: e.total })),
        weakTopics: weak,
        misconceptionCount: Coach.activeMisconceptions(state.misconceptions).length,
        hazard: hazardRows.length >= 2
          ? { best: hazardRows[hazardRows.length - 1].category.replace(/-/g, " "), worst: hazardRows[0].category.replace(/-/g, " ") }
          : null,
        nextStep: weak.length ? `Focus the next session on ${weak[0]}.` : null,
      });
      const done = () => toast("Summary copied", "Paste it into a message to your instructor or parent.", "download");
      const fallback = () => toast("Copy unavailable", "This browser blocked copying — use Settings → Export backup to share the full file instead.", "warn");
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else fallback();
    });
  }

  /* One-page print sheet, adapted from a comparable study app's "print a
   * cheat sheet of your weak spots": same measured inputs as the instructor
   * summary, shaped by Explain.weakSpotSheet and filled with textContent only.
   * The sheet lives outside the app shell, so print CSS can hide everything
   * else without touching the on-screen views. */
  function wirePrintWeakSpots() {
    const btn = $("btnPrintWeakSpots");
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = "1";
    on(btn, "click", () => {
      const { Core, Coach, Explain, CATEGORIES, getState, getBank,
        catQ, catAccuracy, termsForPack, todayStr, toast, readiness } = ctx;
      const state = getState();
      let jurisdiction = state.settings.statePack;
      try {
        const t = termsForPack(state.settings.statePack);
        if (t && t.regionLabel) jurisdiction = t.regionLabel;
      } catch { /* keep the pack id */ }
      const topics = Object.keys(CATEGORIES).map((id) => {
        const qs = catQ(id);
        return {
          id, name: CATEGORIES[id].name,
          mastery: Core.topicMastery(qs, state.qstats),
          acc: catAccuracy(id),
          seen: qs.some((q) => state.qstats[q.id] && state.qstats[q.id].seen > 0),
        };
      });
      const { strong } = Core.strongAndRiskTopics(topics);
      // The home panel shows only two risk topics; the printed sheet is the
      // place to see all of them, bounded to five so it stays one A4 page.
      const weakSource = topics
        .filter((t) => t.acc !== null && (t.mastery < 0.6 || t.acc < 0.8))
        .sort((a, b) => a.mastery - b.mastery)
        .slice(0, 5);
      const weak = weakSource.map((t) => t.name);
      const sheet = Explain.weakSpotSheet({
        jurisdictionLabel: jurisdiction,
        dateISO: todayStr(),
        band: Core.readinessBand(Math.round(readiness() * 100), state.answered > 0).label,
        coveragePct: Math.round(Core.bankCoverage(getBank(), state.qstats) * 100),
        seenCount: getBank().filter((q) => state.qstats[q.id] && state.qstats[q.id].seen > 0).length,
        bankSize: getBank().length,
        answered: state.answered,
        accuracyPct: state.answered ? 100 * state.correctCount / state.answered : null,
        strongTopics: strong.map((t) => ({ name: t.name, masteryPct: t.mastery * 100 })),
        weakTopics: weakSource.map((t) => ({ name: t.name, masteryPct: t.mastery * 100, accuracyPct: t.acc == null ? null : t.acc * 100 })),
        recurringMisconceptions: Coach.activeMisconceptions(state.misconceptions).length,
        recentMocks: state.exams.slice(-3).map((e) => ({ correct: e.correct, total: e.total })),
        nextStep: weak.length ? `Focus the next session on ${weak[0]}.` : null,
      });

      const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
      const fillList = (id, rows) => {
        const el = $(id);
        if (!el) return;
        el.replaceChildren(...rows.map((row) => {
          const li = document.createElement("li");
          const name = document.createElement("b");
          name.textContent = row.name;
          li.appendChild(name);
          if (row.detail) {
            const detail = document.createElement("span");
            detail.textContent = row.detail;
            li.appendChild(detail);
          }
          return li;
        }));
      };
      setText("wpsTitle", sheet.title);
      setText("wpsMeta", sheet.meta);
      const facts = $("wpsFacts");
      if (facts) facts.replaceChildren(...sheet.facts.map((f) => {
        const li = document.createElement("li");
        const label = document.createElement("b");
        label.textContent = f.label;
        const value = document.createElement("span");
        value.textContent = f.value;
        li.append(label, value);
        return li;
      }));
      fillList("wpsStrong", sheet.strong.length ? sheet.strong : [{ name: "None measured yet", detail: "" }]);
      fillList("wpsWeak", sheet.weak.length ? sheet.weak : [{ name: "None identified yet", detail: "" }]);
      fillList("wpsOutstanding", sheet.outstanding.map((line) => ({ name: line, detail: "" })));
      setText("wpsNext", sheet.nextStep);
      setText("wpsFooter", sheet.footer);

      if (typeof window !== "undefined" && typeof window.print === "function") window.print();
      else toast("Print unavailable", "This browser has no print dialog — use Copy summary instead.", "warn");
    });
  }

  function render() {
    const { Core, ACHIEVEMENTS, getState, escapeHTML, icon, fmtTime, levelFor,
      renderFluency,
      renderStudy, readiness,
      PackIds, todayStr } = ctx;
    const state = getState();
    renderProgressSummary();
    renderStudyActivity();
    renderMockTrend();
    wireShareProgress();
    wirePrintWeakSpots();

    const acc = state.answered ? Math.round(100 * state.correctCount / state.answered) : null;
    $("ssAnswered").textContent = state.answered;
    $("ssAccuracy").textContent = acc === null ? "–" : acc + "%";
    $("ssStreak").textContent = state.streak.count;
    $("ssExams").textContent = state.exams.length;
    $("ssTime").textContent = fmtTime(state.timeStudied);
    $("ssHazard").textContent = state.hazardBest ? state.hazardBest + " pts" : "–";

    const lv = levelFor(state.xp);
    $("xpLabel").textContent = "Level " + lv.lvl;
    $("xpCount").textContent = `${lv.into}/${lv.need} XP`;
    $("xpBar").style.setProperty("--w", Math.round(100 * lv.into / lv.need) + "%");

    const ag = $("achGrid");
    ag.innerHTML = "";
    ACHIEVEMENTS.forEach((a) => {
      const has = !!state.achievements[a.id];
      const d = document.createElement("div");
      d.className = "ach" + (has ? " got" : "");
      // Locked and earned differ only by dimming and colour. Say which one in
      // text, so the state survives a screen reader and a monochrome view.
      d.innerHTML = `${icon("award", 20)}<div><span class="sr-only">${has ? "Earned" : "Not yet earned"}: </span><b>${a.name}</b><small>${a.desc}</small></div>`;
      ag.appendChild(d);
    });

    renderFluency();
    renderMasteryList();

    // Test-day sittings show BOTH bars: the generic "pct (correct/total)"
    // line is theory-only, so a hazard-miss fail reads as "88% — failed".
    // A trend line above the list names the repeat miss across sittings.
    const hl = $("historyList");
    let trendEl = $("simTrend");
    const trend = Core.simTrend(state.exams);
    if (trend) {
      if (!trendEl) {
        trendEl = document.createElement("p");
        trendEl.id = "simTrend";
        trendEl.className = "sim-trend";
        hl.before(trendEl);
      }
      trendEl.hidden = false;
      trendEl.textContent = `Test-day: ${trend.text}.`;
    } else if (trendEl) trendEl.hidden = true;
    // Gate record: how often the pre-sim warning fired and what happened.
    // Hidden until a warning has actually fired — no data, no line.
    let gateEl = $("simGateLine");
    const gateStats = Core.simGateStats(state.simGateEvents);
    if (gateStats.warns > 0) {
      if (!gateEl) {
        gateEl = document.createElement("p");
        gateEl.id = "simGateLine";
        gateEl.className = "sim-trend";
        hl.before(gateEl);
      }
      gateEl.hidden = false;
      gateEl.textContent = `Test-day gate: ${gateStats.warns} warning${gateStats.warns === 1 ? "" : "s"} · ` +
        `${gateStats.accepts} tap-through${gateStats.accepts === 1 ? "" : "s"} · ${gateStats.dismisses} stayed to drill.`;
    } else if (gateEl) gateEl.hidden = true;
    const simLine = (rec) => {
      const part = (name, got, need, ok) =>
        `${name} ${got}/${need} ${ok ? "✓" : "✗"}`;
      return `${part("Theory", rec.theory.correct, rec.theory.minCorrect, rec.theory.pass)} · ` +
        `${part("Hazard", rec.hazard.pts, rec.hazard.passPts, rec.hazard.pass)}`;
    };
    hl.innerHTML = state.exams.length
      ? state.exams.slice().reverse().map((e) => {
          const d = new Date(e.date);
          const rec = Core.simRecord(e);
          const cls = rec ? (rec.pass ? "pass" : "fail") : (e.pass ? "pass" : "fail");
          const mark = rec ? rec.pass : e.pass;
          const score = rec ? simLine(rec) : `${Math.round(e.pct * 100)}% (${e.correct}/${e.total})`;
          return `<li class="${cls}">
            <span>${icon(mark ? "check-circle" : "x-circle", 15)} ${escapeHTML(rec ? rec.label : (e.label || "Exam"))}</span>
            <span>${escapeHTML(score)}</span>
            <small>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></li>`;
        }).join("")
      : `<li class="muted">No exams yet — take your first mock exam!</li>`;

    $("selPassMark").value = String(state.settings.passMark);
    $("chkFeedback").checked = !!state.settings.feedback;
    if ($("selDailyGoal")) $("selDailyGoal").value = String(Core.clampDailyGoal(state.settings.dailyGoal));
    {
      const rem = Core.sanitizeReminder(state.settings.reminder);
      if ($("chkReminder")) $("chkReminder").checked = rem.enabled;
      if ($("inpReminderTime")) $("inpReminderTime").value = rem.time;
    }
    if ($("selStatePack")) $("selStatePack").value = PackIds.includes(state.settings.statePack) ? state.settings.statePack : "generic";
    if ($("inpTestDate")) {
      $("inpTestDate").value = state.settings.testDate || "";
      $("inpTestDate").min = todayStr();
    }
    const calNarrative = $("calibrationNarrative");
    if (calNarrative) {
      const samples = predictionCalibrationSamples();
      const narrative = Core.readinessNarrative(Object.assign({
        readinessPct: Math.round(readiness() * 100),
        curve: buildCalibrationCurve(samples),
        riskTopics: [],
        stabilitySpread: null,
      }, CALIBRATION_CONTEXT()));
      calNarrative.textContent = narrative.text;
      $("calibrationDisclaimer").textContent = narrative.disclaimer;
    }
    renderCalibration();
    renderEvidenceReport();
    renderStudy();
  }

  /**
   * Internal learning-evidence report (advanced research section): whether
   * followed Coach recommendations move mastery, misconception resolution
   * rates, coach vs self-directed lift, and retention — each scoped to its
   * sample size, "insufficient evidence" where the data cannot carry a claim.
   */
  function renderEvidenceReport() {
    const host = $("evidenceReport");
    if (!host || !ctx.Evidence) return;
    const state = ctx.getState();
    const events = state.coachEvents || [];
    const rep = ctx.Evidence.evaluate(events, {
      nowMs: Date.now(),
      retentionLog: (state.study && state.study.retentionLog) || [],
    });
    host.replaceChildren(...rep.statements.map((line) => {
      const p = document.createElement("p");
      p.className = "state-note";
      p.textContent = line;
      return p;
    }));
  }

  /* ---------------- official-test predictions (primary calibration) ------- */
  function predictionSnapshot() {
    const { Core, readiness, getBank, getState } = ctx;
    const state = getState();
    const bank = getBank();
    const theoryPct = Math.round(readiness() * 100);
    const practicalLog = Core.practicalLog(state);
    return {
      readinessPct: theoryPct,
      mockAvgPct: Math.round((Core.mockAverage(state.exams) ?? 0) * 100),
      diagnosticPct: (() => {
        const d = state.exams.slice().sort((a, b) => a.date - b.date).find((e) => e.tag === "diagnostic");
        return d ? Math.round(d.pct * 100) : null;
      })(),
      coveragePct: Math.round(Core.bankCoverage(bank, state.qstats) * 100),
      stabilitySpread: (() => {
        const s = Core.mockStability(state.exams, 3);
        return s == null ? null : Math.round(s * 100);
      })(),
      questionsSeen: bank.filter((q) => state.qstats[q.id] && state.qstats[q.id].seen > 0).length,
      studyMinutes: Math.round((state.timeStudied || 0) / 60),
      skillsRated: Object.values(practicalLog.slice(-5).reduce((acc, s) => Object.assign(acc, s.skills || {}), {})),
      bank,
    };
  }

  function predictionCalibrationSamples() {
    const state = ctx.getState();
    return (state.predictions || [])
      .filter((p) => p.outcome && (p.outcome.result === "pass" || p.outcome.result === "fail"))
      .map((p) => ({
        readinessPct: p.readinessPct,
        result: p.outcome.result,
        jurisdiction: p.jurisdiction,
        engineVersion: p.readinessEngineVersion,
        date: p.predictionCreatedAt,
      }));
  }

  function freezeOfficialPrediction() {
    const { Core, getState, save, appVersion } = ctx;
    const state = getState();
    const snapshot = predictionSnapshot();
    const prediction = Core.freezePrediction(state.predictions, state.study.participantId || "local-learner", state.settings.statePack, snapshot, {
      intendedTestDate: state.settings.testDate || undefined,
      nowMs: Date.now(),
      appVersion: appVersion(),
    });
    state.predictions = [...(Array.isArray(state.predictions) ? state.predictions : []), prediction];
    save();
    return prediction;
  }

  /**
   * Calibration samples must never mix engines silently. The ACTIVE
   * jurisdiction and the CURRENT readiness/mastery engine version are applied
   * at the single point where calibration data is consumed.
   */
  function CALIBRATION_CONTEXT() {
    const { Core, getState } = ctx;
    return {
      jurisdiction: getState().settings.statePack,
      engineVersion: Core.MASTERY_VERSION,
    };
  }

  function buildCalibrationCurve(samples) {
    return ctx.Core.calibrationCurve(samples, CALIBRATION_CONTEXT());
  }

  function pendingOutcomePrediction() {
    // The pending row shown to the learner is the one the resolver matches an
    // outcome against — attempt identity lives in Core.resolveAttemptPrediction.
    return ctx.Core.resolveAttemptPrediction(ctx.getState().predictions, { jurisdiction: ctx.getState().settings.statePack });
  }

  function logOutcome(result) {
    const { Core, getState, save, toast, renderHome, renderCalibration } = ctx;
    const state = getState();
    const jurisdiction = state.settings.statePack;
    const snapshot = predictionSnapshot();
    const recorded = Core.recordOfficialOutcome(state.predictions, state.outcomes, result, {
      jurisdiction,
      officialTestDate: Core.validIsoDate(state.settings.testDate) ? state.settings.testDate : null,
      nowMs: Date.now(),
      snapshot: {
        progressPct: snapshot.readinessPct,
        mockAvgPct: snapshot.mockAvgPct,
        coveragePct: snapshot.coveragePct,
        stabilitySpread: snapshot.stabilitySpread ?? 0,
        diagnosticPct: snapshot.diagnosticPct ?? undefined,
        jurisdiction,
        questionsSeen: snapshot.questionsSeen,
        studyMinutes: snapshot.studyMinutes,
      },
    });
    if (recorded.duplicate) {
      toast("Outcome already recorded", "This result was already saved against the frozen prediction.", "chart");
      return;
    }
    state.predictions = recorded.predictions;
    state.outcomes = recorded.outcomes;
    save();
    renderCalibration();
    renderHome();
    // Honest confirmation copy: say what actually happened to the frozen
    // prediction. When nothing attached, this is a retrospective journal
    // entry only — never imply a snapshot was preserved.
    if (recorded.attached) {
      toast("Outcome logged", "Recorded against your frozen prediction. Stored only on this device.", "chart");
    } else {
      toast("Outcome saved to journal", "No frozen prediction matched this attempt, so it was kept as a retrospective entry.", "chart");
    }
  }

  function renderCalibration() {
    const host = $("outcomeList");
    if (!host) return;
    const state = ctx.getState();
    const predictions = Array.isArray(state.predictions) ? state.predictions : [];
    const retrospectives = Array.isArray(state.outcomes) ? state.outcomes : [];
    const rows = [];
    predictions.slice().reverse().forEach((p) => {
      const d = new Date(p.predictionCreatedAt);
      const res = p.outcome ? (p.outcome.result === "pass" ? "PASS" : p.outcome.result === "fail" ? "FAIL" : "?") : "PENDING";
      const row = document.createElement("div");
      row.className = "outcome-row";
      const left = document.createElement("span");
      left.textContent = `${d.toLocaleDateString()} · ${p.jurisdiction} · readiness ${p.readinessPct}% · mocks ${p.mockAvgPct}% · coverage ${p.coveragePct}% `;
      const meta = document.createElement("span");
      meta.className = "outcome-meta";
      meta.textContent = `frozen prediction · attempt ${p.attemptNumber} · ${p.evidenceClass} evidence`;
      left.appendChild(meta);
      const right = document.createElement("b");
      right.className = `res-${p.outcome ? p.outcome.result : "pending"}`;
      right.textContent = res;
      row.append(left, right);
      rows.push(row);
    });
    retrospectives.slice().reverse().forEach((o) => {
      const d = new Date(o.date);
      const resLabel = o.result === "pass" ? "PASS" : o.result === "fail" ? "FAIL" : "?";
      const row = document.createElement("div");
      row.className = "outcome-row";
      const left = document.createElement("span");
      left.textContent = `${d.toLocaleDateString()} · ${o.progressPct}% progress · mock avg ${o.mockAvgPct}% · ${o.questionsSeen} questions `;
      const meta = document.createElement("span");
      meta.className = "outcome-meta";
      meta.textContent = "retrospective journal";
      left.appendChild(meta);
      const right = document.createElement("b");
      right.className = `res-${o.result}`;
      right.textContent = resLabel;
      row.append(left, right);
      rows.push(row);
    });
    host.textContent = "";
    if (!rows.length) {
      const p = document.createElement("p");
      p.className = "muted mx0";
      p.textContent = "No outcomes logged yet.";
      host.appendChild(p);
      return;
    }
    const frag = document.createDocumentFragment();
    rows.forEach((r) => frag.appendChild(r));
    host.appendChild(frag);
  }

  window.RoadReadyStatsUI = {
    /**
     * @param {{Core, Coach, Mastery, Evidence, CATEGORIES, ACHIEVEMENTS,
     *          getState, getBank, catQ, catAccuracy, icon, escapeHTML, fmtTime,
     *          levelFor, hazardScenarioCount, hazardCategories, renderFluency,
     *          renderStudy, readiness, save, toast, renderHome, showView,
     *          openConceptMap, appVersion, PackIds, todayStr}} deps
     */
    init(deps) { ctx = deps; },
    render, renderProgressSummary, renderStudyActivity, renderMockTrend, renderMasteryList, renderEvidenceReport,
    predictionSnapshot, predictionCalibrationSamples, freezeOfficialPrediction,
    CALIBRATION_CONTEXT, buildCalibrationCurve, pendingOutcomePrediction,
    logOutcome, renderCalibration,
  };
})();
