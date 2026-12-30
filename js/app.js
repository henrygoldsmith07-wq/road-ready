/* Road Ready — app logic */
"use strict";

const Core = window.RoadReadyCore;
const Coach = window.RoadReadyCoach;
const Explain = window.RoadReadyExplain;
const Evidence = window.RoadReadyEvidence;
const Mastery = window.RoadReadyMastery;
const Format = window.RoadReadyFormat || {};
const Packs = window.RoadReadyPacks;
const BLUEPRINTS = (window.RoadReadyBlueprints || {}).EXAM_BLUEPRINTS || {};
const Jur = window.RoadReadyJurisdictions || {};
const AccountUI = window.RoadReadyAccountUI;
const Guide = window.RoadReadyGuide;
// Practical-log UI lives in js/practical-ui.js; it gets its dependencies here
// instead of reaching into this file's scope.
const PracticalUI = window.RoadReadyPracticalUI;
const StudyUI = window.RoadReadyStudyUI;
// Extracted UI domains (same DI style as practical-ui/study-ui): each gets its
// dependencies explicitly here instead of reaching into this file's scope.
const FlashcardsUI = window.RoadReadyFlashcardsUI;
const ReviewUI = window.RoadReadyReviewUI;
const ResultsUI = window.RoadReadyResultsUI;
const HomeUI = window.RoadReadyHomeUI;
const QuizUI = window.RoadReadyQuizUI;
const ConceptMapUI = window.RoadReadyConceptMapUI;
const StatsUI = window.RoadReadyStatsUI;
const CommuteUI = window.RoadReadyCommuteUI;
const Sources = window.RoadReadySources;
const SourcesUI = window.RoadReadySourcesUI;
if (PracticalUI) {
  PracticalUI.init({
    Core,
    form: { conditions: new Set(), roadTypes: new Set(), skills: {} },
    getState: () => state,
    save: () => save(),
    render: () => renderPractical(),
    toast,
    todayStr: () => todayStr(),
    readiness: () => readiness(),
  });
}
/** Delegates to js/practical-ui.js (absent only if that script failed to load). */
function renderPractical() {
  if (PracticalUI) PracticalUI.render();
}

if (StudyUI) {
  StudyUI.init({
    Core,
    CATEGORIES,
    getState: () => state,
    save: () => save(),
    getBank: () => bank,
    appVersion: () => APP_VERSION,
  });
}
/** Delegates to js/study-ui.js (absent only if that script failed to load). */
function renderStudy() {
  if (StudyUI) StudyUI.render();
}

// Shared dependencies for the extracted UI modules. Resolved lazily because
// several helpers (bank, state, byId) are declared later in this file — a
// direct reference here would hit the temporal dead zone at load time and
// crash the app on boot. Every late-bound entry is a thunk or accessor.
function extractedDeps() {
  return {
    Core, Coach, Explain, Mastery, CATEGORIES, SIGNS, signSVG,
    getState: () => state,
    getBank: () => bank,
    getQuestion: (id) => byId[id],
    icon,
    escapeHTML,
    sourceCitationHTML,
    citationForQuestion: (q) => Packs.citationForQuestion(q),
    // Verified teaching for a concept: curated rule + named trap where the
    // bank names one, otherwise the bank's own provenance-resolved
    // explanation (see js/concepts.js conceptMeta). No new factual claims.
    conceptMeta: (key, jurisdiction) => (window.RoadReadyConcepts
      ? window.RoadReadyConcepts.conceptMeta(key, jurisdiction == null ? state.settings.statePack : jurisdiction)
      : null),
    signArt: (id, size) => signArt(id, size),
    startPractice: (qs, label, backTo, marathon) => startPractice(qs, label, backTo, marathon),
    shuffle: (arr) => shuffle(arr),
    showView: (name) => showView(name),
    unlock,
    save: () => save(),
    termsForPack: (packId) => termsForPack(packId),
  };
}
if (FlashcardsUI) FlashcardsUI.init(extractedDeps());
if (ReviewUI) ReviewUI.init(Object.assign(extractedDeps(), { alert: (msg) => alert(msg) }));
if (ResultsUI) ResultsUI.init(extractedDeps());
if (StatsUI) {
  StatsUI.init(Object.assign(extractedDeps(), {
    // ACHIEVEMENTS is declared later in this file — a direct reference here
    // would hit the temporal dead zone at load time and crash boot.
    ACHIEVEMENTS: Core.ACHIEVEMENTS,
    catQ: (id) => catQ(id),
    catAccuracy: (id) => catAccuracy(id),
    readiness: () => readiness(),
    fmtTime,
    levelFor,
    hazardScenarioCount: () => HZ_SCENARIOS.length,
    hazardCategories: (name) => {
      const sc = (typeof HZ_SCENARIOS !== "undefined" ? HZ_SCENARIOS : []).find((s) => s.name === name);
      return sc ? sc.category : null;
    },
    hazardCategoryLabel: (cat) => (HazardScenarios && HazardScenarios.categoryLabel
      ? HazardScenarios.categoryLabel(cat) : String(cat || "").replace(/-/g, " ")),
    renderFluency: () => renderFluency(),
    renderStudy: () => renderStudy(),
    save: () => save(),
    toast,
    renderHome: () => renderHome(),
    showView: (name) => showView(name),
    openConceptMap: (id) => {
      if (ConceptMapUI) { ConceptMapUI.render(id); showView("conceptmap"); }
    },
    appVersion: () => APP_VERSION,
    PackIds: Packs.PACK_IDS,
    todayStr: () => todayStr(),
  }));
}

if (HomeUI) {
  HomeUI.init(Object.assign(extractedDeps(), {
    Evidence,
    catQ: (id) => catQ(id),
    catAccuracy: (id) => catAccuracy(id),
    readiness: () => readiness(),
    todayStr: () => todayStr(),
    validTestDate: () => validTestDate(),
    hazardInfoForPack: (packId) => hazardInfoForPack(packId),
    hazardScenarioCount: () => HZ_SCENARIOS.length,
    checkProgressAchievements,
    levelFor,
    predictionCalibrationSamples: () => predictionCalibrationSamples(),
    buildCalibrationCurve: (samples) => buildCalibrationCurve(samples),
    CALIBRATION_CONTEXT: () => CALIBRATION_CONTEXT(),
    ConceptMapUI,
  }));
}

if (ConceptMapUI) {
  ConceptMapUI.init(Object.assign(extractedDeps(), {
    startPractice: (qs, label, backTo, marathon) => startPractice(qs, label, backTo, marathon),
    showView: (name) => showView(name),
  }));
}

if (QuizUI) {
  QuizUI.init(Object.assign(extractedDeps(), {
    getSession: () => session,
    recordAnswer: (q, right) => recordAnswer(q, right),
    finishSession: (timedOut) => finishSession(timedOut),
    save: () => save(),
    speak: (text) => speak(text),
  }));
}

if (CommuteUI) {
  CommuteUI.init({
    Core,
    getState: () => state,
    getBank: () => bank,
  });
}

/** Delegates to js/home-ui.js (absent only if that script failed to load). */
function renderHome() { if (HomeUI) HomeUI.render(); try { renderResumeBanner(); } catch { /* banner is additive */ } }
/** Commute Mode: weakest-rules audio review (exposure only, no mastery writes). */
function renderCommute() { if (CommuteUI) CommuteUI.render(); }
function openCommute() { renderCommute(); showView("commute"); }

/** Delegates to js/flashcards-ui.js (absent only if that script failed to load). */
function renderFlashcards() { if (FlashcardsUI) FlashcardsUI.render(); }
function flipCard() { if (FlashcardsUI) FlashcardsUI.flipCard(); }
function fcMove(d) { if (FlashcardsUI) FlashcardsUI.fcMove(d); }
function fcMark(known) { if (FlashcardsUI) FlashcardsUI.fcMark(known); }
function fcIds() { return FlashcardsUI ? FlashcardsUI.fcIds() : Object.keys(SIGNS); }
function signArt(id, size) { return FlashcardsUI ? FlashcardsUI.signArt(id, size) : signSVG(id, size, ""); }

/** Delegates to js/review-ui.js. */
function renderReview() { if (ReviewUI) ReviewUI.render(); }
function renderFluency() { if (ReviewUI) ReviewUI.renderFluency(); }

/** Delegates to js/results-ui.js; returns the post-mock drill for the session. */
function showResults(r) {
  if (ResultsUI) { ResultsUI.show(r, session); return; }
  showView("results");
}

function startDiagnostic() {
  quizBackTarget = "stats";
  const qs = Core.assembleExam({ bank, n: 20, samplingMode: "fixed", seed: 0xD1A6 });
  session = { mode: "exam", tag: "diagnostic", label: "Baseline Diagnostic", questions: qs, i: 0, correct: 0, answers: [], timeLeft: Core.timeLimitSecs(qs.length), endTs: 0, timerId: null };
  beginQuiz();
}

function startRetentionProbes() {
  const pool = Core.retentionProbePool(bank, state.qstats, state.study.retentionLog, Date.now());
  if (!pool.length) return;
  quizBackTarget = "stats";
  session = { mode: "practice", tag: "retention", label: "Memory Check", questions: shuffle(pool), i: 0, correct: 0, answers: [], endTs: 0, timerId: null, marathon: false, requeued: {} };
  beginQuiz();
}
const FALLBACK_TERMS = {
  agencyShort: "DMV",
  heroWalkInto: "DMV",
  examName: "knowledge test",
  examShort: "written test",
  learnerPermit: "learner's permit",
  regionLabel: "state",
  rulesLabel: "State Rules",
  sourceLabel: "the official driver handbook",
};
const FALLBACK_HAZARD = { includedInExam: false, positioning: "bonus training", tagline: "bonus training — not part of most U.S. knowledge exams" };
/* Country follows the selected pack through the jurisdiction registry.
   Keeps terminology, hazard positioning and exam naming data-driven. */
function countryForPack(packId) {
  // No-arg calls resolve the selected pack — the same convention
  // termsForPack and hazardInfoForPack use below. Without this step a no-arg
  // call reached jurisdictionForRegion(undefined), which falls back to the
  // launch jurisdiction, so first-run copy could name the wrong country next
  // to the right exam terms ("United States Highway Code … DVSA").
  if (packId == null && typeof state !== "undefined") packId = state.settings.statePack;
  if (typeof Jur.jurisdictionForRegion === "function") return Jur.jurisdictionForRegion(packId);
  const all = (Jur.JURISDICTIONS) || {};
  const selected = Object.values(all).find((country) =>
    country && country.active && Array.isArray(country.regions) && country.regions.includes(packId)
  );
  if (selected) return selected;
  if (Jur.ACTIVE_COUNTRY && all[Jur.ACTIVE_COUNTRY]) return all[Jur.ACTIVE_COUNTRY];
  return Object.values(all).find((country) => country && country.active) || null;
}
function termsForPack(packId) {
  const c = countryForPack(packId == null ? (typeof state !== "undefined" ? state.settings.statePack : null) : packId);
  return (c && c.terminology) || FALLBACK_TERMS;
}
function hazardInfoForPack(packId) {
  const c = countryForPack(packId == null ? (typeof state !== "undefined" ? state.settings.statePack : null) : packId);
  return (c && c.hazardPerception) || FALLBACK_HAZARD;
}
const APP_VERSION = "1.1.0";
const STORE_KEY = "roadready.v1";
/* Cross-tab write guard. State is loaded once per tab and written as a whole,
 * so two open tabs otherwise overwrite each other's newer progress. Every save
 * bumps a revision in a separate key with a fingerprint of the saved state; a
 * tab that sees a different, newer state from elsewhere stops writing and asks
 * to reload. An identical-state save from another tab (e.g. its first boot) is
 * not a conflict. */
const META_KEY = "roadready.meta.v1";
const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
let localRev = 0;
let localFp = ""; // fingerprint of the state this tab last loaded or wrote
let localMark = ""; // progress counters; boot-time normalisation changes other fields
let staleTab = false;
function progressMark(s) {
  const st = s || {};
  const qstats = st.qstats && typeof st.qstats === "object" ? st.qstats : {};
  return [st.answered || 0, st.correctCount || 0, (st.exams || []).length, Object.keys(qstats).length].join("|");
}
function stateFingerprint(s) {
  const text = JSON.stringify(s || {});
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
/** @returns {any} element by id — vanilla app, DOM types vary per caller */
const $ = (id) => document.getElementById(id);
const on = (el, ev, fn) => el.addEventListener(ev, fn);

/* ---------------- state ---------------- */
let storageOk = true;
  try { localStorage.setItem("roadready.probe", "1"); localStorage.removeItem("roadready.probe"); }
  catch { storageOk = false; }
if (!storageOk) setTimeout(() => showPersistenceWarning("unavailable"), 0);
const memStore = {};
const rawGet = (k) => storageOk ? localStorage.getItem(k) : (memStore[k] ?? null);
const rawSet = (k, v) => { if (storageOk) localStorage.setItem(k, v); else memStore[k] = v; };

let state = loadState();

function readMeta() {
  try {
    const m = JSON.parse(rawGet(META_KEY) || "null");
    const rev = m && Number.isFinite(Number(m.rev)) ? Math.floor(Number(m.rev)) : 0;
    return {
      rev: Math.max(0, rev),
      tab: m && typeof m.tab === "string" ? m.tab : "",
      fp: m && typeof m.fp === "string" ? m.fp : "",
      mark: m && typeof m.mark === "string" ? m.mark : "",
    };
  } catch { return { rev: 0, tab: "", fp: "", mark: "" }; }
}
localRev = readMeta().rev;
localFp = stateFingerprint(state);
localMark = progressMark(state);

function showStaleTabBanner() {
  const host = document.getElementById("tabStaleBanner");
  if (!host || staleTab) return;
  staleTab = true;
  host.hidden = false;
  host.replaceChildren();
  const box = document.createElement("div");
  box.className = "resume-box tab-stale-box";
  box.setAttribute("role", "alert");
  const text = document.createElement("div");
  text.className = "resume-text";
  text.textContent = "Progress changed in another tab. This tab is read-only until you reload — reloading will show the newest saved progress.";
  const row = document.createElement("div");
  row.className = "resume-actions";
  const reloadBtn = document.createElement("button");
  reloadBtn.type = "button";
  reloadBtn.className = "btn primary";
  reloadBtn.textContent = "Reload";
  reloadBtn.addEventListener("click", () => location.reload());
  row.appendChild(reloadBtn);
  box.append(text, row);
  host.appendChild(box);
}

function remoteStateIsNewer(meta) {
  if (!meta.tab || meta.tab === TAB_ID || meta.rev <= localRev) return false;
  // Progress counters are the conflict signal: a second tab's boot save can
  // change timestamps/settings without changing what the learner has done.
  if (meta.mark) return meta.mark !== localMark;
  return !meta.fp || meta.fp !== localFp; // legacy metadata
}
window.addEventListener("storage", (e) => {
  if (e.key !== STORE_KEY && e.key !== META_KEY) return;
  if (remoteStateIsNewer(readMeta())) showStaleTabBanner();
});

function loadState() {
  let parsed;
  try {
    const raw = rawGet(STORE_KEY);
    parsed = raw ? JSON.parse(raw) : undefined;
  } catch {
    parsed = undefined;
  }
  const m = Core.migrateState(parsed, { packIds: Packs.PACK_IDS });
  m.warnings.forEach((w) => console.warn("[road-ready] state:", w));
  return m.state;
}
function showPersistenceWarning(kind) {
  const host = document.getElementById("toasts");
  if (!host) return;
  let el = document.getElementById("storageWarning");
  if (!el) {
    el = document.createElement("div");
    el.id = "storageWarning";
    el.className = "toast warning";
    el.setAttribute("role", "alert");
    host.appendChild(el);
  }
  el.innerHTML = `${icon("alert", 17)}<div><b>Progress is not being saved</b><small>${kind === "quota" ? "Storage is full — export a backup and free browser storage." : kind === "unavailable" ? "Browser storage is unavailable — export a backup if possible." : "The last save could not be completed. Your latest activity may be lost."}</small></div>`;
}
function save() {
  // Re-check at write time: a storage event can still be queued when this tab
  // tries to save, so the flag alone would let a stale write through.
  if (staleTab || remoteStateIsNewer(readMeta())) {
    showStaleTabBanner();
    return;
  }
  try {
    // State first, revision second: another tab sees the data event and then
    // the revision bump, never the other way round.
    rawSet(STORE_KEY, JSON.stringify(state));
    localFp = stateFingerprint(state);
    localMark = progressMark(state);
    localRev = readMeta().rev + 1;
    rawSet(META_KEY, JSON.stringify({ rev: localRev, tab: TAB_ID, fp: localFp, mark: localMark, at: Date.now() }));
    const el = document.getElementById("storageWarning");
    if (el) el.remove();
  } catch (e) {
    showPersistenceWarning(e && (e.name === "QuotaExceededError" || e.code === 22 || /quota/i.test(String(e && e.message))) ? "quota" : "write");
  }
}
const todayStr = () => Core.localDay(Date.now());
const yesterdayStr = () => Core.localDayBefore(todayStr(), 1);

function touchStreak() {
  const t = todayStr();
  state.streak = Core.touchStreak(state.streak, t, yesterdayStr());
}

/* ---------------- study reminders (on-device only) ---------------- *
 * No server, no push subscription, no account: the reminder fires while the
 * app is open (system Notification when granted, toast otherwise) and the
 * home screen carries a persistent nudge when the learner returns. The
 * settings copy says exactly this, so nobody expects background alerts.
 * All scheduling inputs are pure Core helpers — unit-tested in
 * tests/reminders.test.js. */
let reminderTimer = null;
let riskToastShown = false;
const localHM = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
function msUntilTime(timeStr, now) {
  const at = new Date(now.getTime());
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr || "");
  if (m) at.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at.getTime() - now.getTime();
}
function reminderCopy() {
  const goal = Core.clampDailyGoal(state.settings.dailyGoal);
  const plan = Core.studyPlan(bank, state.qstats, state.exams, state.daily, state.settings.testDate, todayStr(), goal);
  const streak = state.streak && state.streak.count > 0 ? ` \u00B7 ${state.streak.count}-day streak on the line` : "";
  return plan.remainingToday > 0
    ? `${plan.remainingToday} to hit your ${plan.dailyTarget} goal${streak}`
    : "Goal already done \u2014 a quick review keeps the streak alive.";
}
function fireReminder() {
  const now = new Date();
  if (Core.reminderDue(state.settings, todayStr(), localHM(now))) {
    state.settings.reminder.lastFired = todayStr();
    save();
    const title = "Time for today's questions";
    const sub = reminderCopy();
    if ("Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body: sub }); }
      catch { toast(title, sub, "clock"); }
    } else toast(title, sub, "clock");
  }
  scheduleReminder();
}
function scheduleReminder() {
  if (reminderTimer) { clearTimeout(reminderTimer); reminderTimer = null; }
  const r = Core.sanitizeReminder(state.settings.reminder);
  if (!r.enabled) return;
  reminderTimer = setTimeout(fireReminder, Math.min(msUntilTime(r.time, new Date()), 2147483647));
}
function updateReminderNote() {
  const el = $("reminderNote");
  if (!el) return;
  const r = Core.sanitizeReminder(state.settings.reminder);
  if (!r.enabled) {
    el.textContent = "Off. Everything stays on this device: at your time Road Ready shows a system notification while it is open, and the home screen nudges you when you return. It cannot alert you while closed \u2014 there is no server to send one.";
    return;
  }
  const when = r.time.split(":");
  const h12 = Number(when[0]) % 12 || 12;
  const label = `${h12}:${when[1]} ${Number(when[0]) >= 12 ? "PM" : "AM"}`;
  const perm = ("Notification" in window) ? Notification.permission : "unsupported";
  el.textContent = perm === "granted"
    ? `On \u00B7 ${label}. Shows a system notification at your time while Road Ready is open, plus a home-screen nudge when you return. Nothing leaves this device.`
    : perm === "denied"
      ? `On \u00B7 ${label}, but this browser blocks notifications \u2014 allow them in site settings for the alert, or rely on the home-screen nudge at your time. Nothing leaves this device.`
      : `On \u00B7 ${label}. This browser has no notification support, so the home-screen nudge carries the reminder. Nothing leaves this device.`;
}
function maybeStreakRiskToast() {
  if (riskToastShown) return;
  riskToastShown = true;
  if (!Core.streakAtRisk(state.streak, state.daily, todayStr(), yesterdayStr())) return;
  const goal = Core.clampDailyGoal(state.settings.dailyGoal);
  const done = Core.dailyCount(state.daily, todayStr());
  toast(`${state.streak.count}-day streak at risk`,
    `Answer ${Math.max(0, goal - done)} question${goal - done === 1 ? "" : "s"} today to keep it alive.`,
    "zap");
}
/* ---------------- import / export ---------------- */
function exportProgress() {
  const blob = new Blob([Core.exportBundle(state)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `road-ready-progress-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importProgress(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const r = Core.parseImport(String(reader.result || ""), { packIds: Packs.PACK_IDS });
    if (!r.ok) { alert("That file doesn't look like a Road Ready backup (" + r.error + ")."); return; }
    if (!confirm(r.warnings.length
      ? "This backup is from another app version (" + r.warnings.join(", ") + "). Import anyway?"
      : "Replace current progress with this backup?")) return;
    state = r.state;
    bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
    save();
    renderStateFacts();
    renderHome(); renderStats(); renderFlashcards();
    toast("Progress imported", "Your history is back.", "download");
  };
  // A file that cannot be read must say so; without this the Restore button
  // looked inert and learners assumed their backup had been applied.
  reader.onerror = () => alert("That file could not be read. Try again.");
  reader.readAsText(file);
}

/* Optional account + sync.
 *
 * Loaded LAZILY, on the first time the learner opens Settings, not at boot.
 * Two reasons this matters beyond tidiness:
 *
 *   1. Privacy. Calling /api/auth/session on every page load tells the server
 *      when each learner is active, before they have asked for anything
 *      account-shaped. The panel this probes for lives only in Settings, and
 *      is hidden entirely on deployments with no accounts configured.
 *   2. Offline. An offline-first app should not need a round-trip to render
 *      its home screen. Booting from cache is now zero-network by construction.
 *
 * The probe is idempotent: repeat navigations to Settings reuse the first
 * result, so it still costs at most one request per session. */
let accountReady = false;
async function initAccount() {
  if (accountReady) return;
  if (!AccountUI || !window.RoadReadyAccount) return;
  await AccountUI.init({
    account: window.RoadReadyAccount,
    getBundle: () => Core.exportBundle(state),
    parseBundle: (text) => Core.parseImport(text, { packIds: Packs.PACK_IDS }),
    applyState: (nextState) => {
      state = nextState;
      bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
      save();
      renderStateFacts();
      renderHome(); renderStats(); renderFlashcards();
    },
  });
  accountReady = true;
}

const openSettings = () => { void initAccount(); showView("settings"); };

/* ---------------- XP, levels & achievements ---------------- */
const ACHIEVEMENTS = Core.ACHIEVEMENTS;
function levelFor(xp) { return Core.levelFor(xp); }
function toast(title, sub, ic) {
  const host = document.getElementById("toasts");
  if (!host) return;
  const t = document.createElement("div");
  t.className = "toast";
  t.setAttribute("role", "status");
  const box = document.createElement("div");
  const head = document.createElement("b");
  head.textContent = title;
  box.appendChild(head);
  if (sub) {
    const small = document.createElement("small");
    small.textContent = sub;
    box.appendChild(small);
  }
  // icon() emits trusted static SVG; title/sub are user-visible strings and
  // are set via textContent so they can never become markup.
  t.innerHTML = `${icon(ic || "award", 17)}`;
  t.appendChild(box);
  host.appendChild(t);
  setTimeout(() => t.classList.add("out"), 3200);
  setTimeout(() => t.remove(), 3700);
}
function unlock(id) {
  if (state.achievements[id]) return;
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return;
  state.achievements[id] = Date.now();
  save();
  toast("Achievement: " + a.name, a.desc, "award");
}
function addXP(n) {
  const before = levelFor(state.xp).lvl;
  state.xp += n;
  const after = levelFor(state.xp);
  save();
  if (after.lvl > before) toast("Level " + after.lvl + " reached", "Keep going — you're building real muscle memory.", "sparkles");
}
/* Build the pure progress snapshot the achievement evaluator consumes. */
function achievementSnapshot(sessionAnswers) {
  return {
    answered: state.answered,
    accuracy: state.answered ? state.correctCount / state.answered : 0,
    streak: state.streak.count,
    examsPassed: state.exams.filter(e => e.pass).length,
    hazardBest: state.hazardBest,
    // The run's own denominator (12 scenes of training, 14 in the simulation)
    // is recorded when it finishes — the full bank's 35 scenes is not a run.
    hazardPct: state.hazardPct || 0,
    readinessPct: Math.round(readiness() * 100),
    allSignsKnown: fcIds().every(id => state.fcKnown[id]),
    perfectRun: !!(session && session.perfectRun),
    sessionAnswers: sessionAnswers != null ? sessionAnswers : (session && session.answers ? session.answers.length : 0),
  };
}
function checkProgressAchievements() {
  const have = state.achievements;
  Core.evaluateAchievements(achievementSnapshot()).forEach(id => unlock(id));
  void have;
}

/* ---------------- read-aloud (TTS) ---------------- */
function ttsSupported() {
  return typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
}
function applyTTS() {
  const b = $("btnTTS");
  b.hidden = !ttsSupported();
  b.classList.toggle("on", !!state.settings.tts);
  // The button declared aria-pressed="false" in the markup and never updated
  // it, so a screen reader announced "not pressed" while narration was on.
  b.setAttribute("aria-pressed", state.settings.tts ? "true" : "false");
  // Short label fits the 1/3-width button on a phone; state is conveyed by
  // aria-pressed and the .on styling, not by wrapping the visible text.
  b.innerHTML = `${icon(state.settings.tts ? "volume" : "volume-off", 13)} Read aloud`;
}
function speak(text) {
  if (!state.settings.tts || !ttsSupported() || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    speechSynthesis.speak(u);
  } catch { /* speech unavailable — silently ignore */ }
}
function stopSpeaking() {
  if (ttsSupported()) { try { speechSynthesis.cancel(); } catch (e) { console.warn("[road-ready] speech:", e); } }
}

/* ---------------- study time tracking ---------------- */
let ttTick = 0;
setInterval(() => {
  // A background tab still has an active view. Without this guard a tab left
  // open overnight banks hours of "study time", polluting Progress and the
  // outcome-journal snapshots used for calibration.
  if (document.hidden) return;
  const v = document.querySelector(".view.active");
  if (!v) return;
  if (["view-quiz", "view-flashcards", "view-review", "view-hazard", "view-commute"].includes(v.id)) {
    state.timeStudied = (state.timeStudied || 0) + 1;
    if (++ttTick % 20 === 0) save();
  }
}, 1000);
function fmtTime(s) {
  if (!s) return "0m";
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? h + "h " + m + "m" : m + "m";
}

/* ---------------- helpers ---------------- */
/* The GB pack loads on demand (see Packs.ensureUkPack): ALL_QUESTIONS grows
   when it arrives, via refreshBank(). Anything that switches the active pack
   to UK awaits the load first; US/generic sessions never parse the 1.6MB. */
let ALL_QUESTIONS = QUESTIONS.concat(Packs.allPackQuestions());
let bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
const byId = {};
function indexQuestions(list) { list.forEach(q => { byId[q.id] = q; }); }
indexQuestions(ALL_QUESTIONS);
function refreshBank() {
  ALL_QUESTIONS = QUESTIONS.concat(Packs.allPackQuestions());
  indexQuestions(ALL_QUESTIONS);
  bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
}
/* Switch to the given pack, loading the GB bank first when needed. Returns
   false (leaving the previous pack active) when the load fails offline. */
async function switchPack(packId) {
  if (packId === "UK") {
    // The refresh is unconditional: the bank builders snapshot packs at parse
    // time, so even an already-loaded pack may postdate ALL_QUESTIONS (the
    // idle preload usually wins the race against the user's first tap).
    if (!Packs.ukLoaded()) {
      try {
        await Packs.ensureUkPack();
      } catch {
        toast("Great Britain pack unavailable", "That bank downloads once, on your first online visit — reconnect and try again. Keeping your current pack.", "warn");
        return false;
      }
    }
    refreshBank();
  }
  state.settings.statePack = packId;
  save();
  bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
  try { clearResume(); } catch { /* pack switch invalidates any snapshot */ }
  // A GB load can finish while the setup view is already on screen. The
  // uk-ready event fires BEFORE this function resumes and sets statePack, so
  // its repaint is skipped; repaint here as well or the learner keeps looking
  // at the previous jurisdiction's options until they navigate away.
  repaintPackViews();
  return true;
}
/* Switching to GB can await a one-time ~1.6MB download. Hold the controls and
 * announce progress so the chooser does not look dead, then restore whatever
 * state they were in (including on a failed load, whose toast comes from
 * switchPack itself). */
async function switchPackWithFeedback(sel, nextBtn, status) {
  const target = sel.value;
  let statusEl = status;
  if (target === "UK" && !statusEl) {
    // Onboarding has no pack note of its own, so make a small polite one next
    // to the select. Settings reuses its existing #statePackNote instead.
    statusEl = document.createElement("p");
    statusEl.className = "setting-note pack-load-status";
    const parent = sel.parentElement || document.body;
    if (sel.nextSibling) parent.insertBefore(statusEl, sel.nextSibling);
    else parent.appendChild(statusEl);
  }
  const originalText = statusEl ? statusEl.textContent : "";
  const originalRole = statusEl ? statusEl.getAttribute("role") : null;
  const originalLive = statusEl ? statusEl.getAttribute("aria-live") : null;
  const wasSelDisabled = sel.disabled;
  const wasNextDisabled = nextBtn ? nextBtn.disabled : false;
  if (target === "UK") {
    statusEl.textContent = "Downloading Great Britain questions…";
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    sel.disabled = true;
    if (nextBtn) nextBtn.disabled = true;
  }
  try {
    return await switchPack(target);
  } finally {
    sel.disabled = wasSelDisabled;
    if (nextBtn) nextBtn.disabled = wasNextDisabled;
    if (statusEl) {
      statusEl.textContent = originalText;
      if (originalRole == null) statusEl.removeAttribute("role"); else statusEl.setAttribute("role", originalRole);
      if (originalLive == null) statusEl.removeAttribute("aria-live"); else statusEl.setAttribute("aria-live", originalLive);
    }
  }
}
/* Late-arriving GB bank (idle preload or a load that resolved after the user
   moved on): fold it into the banks and repaint whatever is showing counts
   from them. Without this, a setup view rendered mid-load keeps showing an
   empty bank even though the questions are now on the device. */
function repaintPackViews() {
  renderStateFacts();
  renderHome();
  renderFlashcards();
  if ($("view-setup") && $("view-setup").classList.contains("active") && _setupMode) {
    startSetup(_setupMode, _setupFocus || undefined);
  }
}
function onUkReady() {
  refreshBank();
  if (state.settings.statePack !== "UK") return;
  repaintPackViews();
}
if (typeof window !== "undefined") {
  window.addEventListener("roadready:uk-ready", onUkReady);
}
const catQ = (cat) => bank.filter(q => q.cat === cat);
const shuffle = (arr) => Core.shuffle(arr);

/* mastery: 0 (unseen) .. 1 (nailed) */
const readiness = () => Core.readiness(bank, state.qstats, state.exams);
const missedQuestions = () => Core.missedQuestions(bank, state.qstats);
const catAccuracy = (cat) => Core.catAccuracy(catQ(cat), state.qstats);
const validTestDate = () => Core.validIsoDate(state.settings.testDate) && Core.daysBetweenLocalDates(todayStr(), state.settings.testDate) >= 0;

/* adaptive pool: unseen & previously-missed questions surface more often;
   scheduled-due ones most of all (weak-topic scheduling) */
const adaptivePool = () => Core.buildAdaptivePool(bank, state.qstats, state.flagged);
const pickWeighted = (pool, n) => Core.pickWeighted(pool, n);

/* ---------------- router ---------------- */
let quizBackTarget = "home";

/* Every screen the top-bar Back control can return to. The control says where
 * it actually goes: "Go back" implies a history this app does not keep (a
 * session returns to wherever it was launched from, the sources ledger to the
 * guide). Unknown targets fall back to Home, matching the click handler. */
const BACK_LABELS = {
  home: "Back to Home",
  guide: "Back to the Study Guide",
  review: "Back to Weaknesses",
  conceptmap: "Back to the Concept Map",
  setup: "Back to practice setup",
  stats: "Back to Your Progress",
};

function showView(name) {
  const prev = document.querySelector(".view.active");
  const prevName = prev ? prev.id.replace(/^view-/, "") : "";
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const v = $("view-" + name);
  if (v) v.classList.add("active");
  // Quiz TTS and Commute audio share speechSynthesis: always cancel app speech
  // on navigation, and sync Commute state when leaving it so a stale "Pause"
  // label can't survive after its audio was cancelled (commute->quiz bled
  // audio before this). Entering commute is safe: playback starts on Play.
  if (prevName === "commute" && name !== "commute" && CommuteUI) {
    try { CommuteUI.stop(); } catch { /* audio sync is additive */ }
  }
  try { stopSpeaking(); } catch { /* never break routing for audio */ }
  // Back is hidden only on Home: every other view (quiz, commute, hazard,
  // concept map, review, stats, the sources ledger…) leaves through the top
  // bar — to Home, or to where it was opened from. Bottom-nav tabs stay the
  // primary switcher; Back is the escape hatch, and its label names its target.
  const back = $("btnBack");
  back.hidden = (name === "home");
  const backTarget = name === "quiz" ? (quizBackTarget || "home") : (name === "sources" ? "guide" : "home");
  const backLabel = BACK_LABELS[backTarget] || BACK_LABELS.home;
  back.setAttribute("aria-label", backLabel);
  back.title = backLabel;
  /* Which bottom-nav section owns this screen. Child screens belong to the
     section the learner entered from: a setup list is Practice or Exam
     depending on its mode, a sitting belongs to its own mode, and screens with
     a single parent name it. Without this, entering Practice, Exam or a sitting
     un-selected every tab — the primary switcher claimed the learner was in no
     section at all. */
  const navOwner = (() => {
    if (name === "setup") return _setupMode === "exam" ? "exam" : "practice";
    if (name === "quiz" || name === "results") {
      try { return session && session.mode === "exam" ? "exam" : "practice"; } catch { return "practice"; }
    }
    if (name === "sources") return "guide";
    if (name === "conceptmap") return "stats";
    // The hazard section of a test-day sitting is still Exam; a standalone run
    // is the Home card's training. Same view, two owners.
    if (name === "hazard") {
      try { return session && session.sim ? "exam" : "home"; } catch { return "home"; }
    }
    if (name === "practical" || name === "commute") return "home";
    return name;
  })();
  /** @type {NodeListOf<HTMLElement>} */(/** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll("#bottomNav button"))).forEach(b => {
    const isActive = b.dataset.nav === navOwner;
    b.classList.toggle("active", isActive);
    if (isActive) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  try {
    const titles = { home: "Road Ready — Pass Your Driving Test", quiz: "Road Ready — Quiz", commute: "Road Ready — Commute Mode", stats: "Road Ready — Your Progress", flashcards: "Road Ready — Signs", guide: "Road Ready — Study Guide", review: "Road Ready — Weaknesses", hazard: "Road Ready — Hazard Perception", setup: "Road Ready — Practice", results: "Road Ready — Results", sources: "Road Ready — Sources", practical: "Road Ready — Drive Log", settings: "Road Ready — Settings & Data", conceptmap: "Road Ready — Concept Map" };
    let pageTitle = titles[name];
    // The setup view serves both sections and the concept map takes its topic
    // name from the heading — a static "Practice"/"Concept Map" title would
    // misname the page the learner is on.
    if (name === "setup") pageTitle = _setupMode === "exam" ? "Road Ready — Mock Exam" : "Road Ready — Practice";
    if (name === "conceptmap" && v) {
      const head = v.querySelector("h1");
      const topic = head ? head.textContent.trim() : "";
      if (topic) pageTitle = `Road Ready — ${topic}`;
    }
    if (pageTitle) document.title = pageTitle;
  } catch { /* title is a courtesy */ }
  window.scrollTo(0, 0);
  // Screen-reader + keyboard courtesy: move focus to the new view's heading
  // so announcements follow the visual change. Wrapped in try/catch — focus
  // must never break routing. Quiz keeps its own per-question focus.
  if (name !== "quiz" && v) {
    try {
      const head = v.querySelector("h1, h2");
      if (head) {
        if (!head.hasAttribute("tabindex")) head.setAttribute("tabindex", "-1");
        head.focus({ preventScroll: true });
      }
    } catch { /* focus is a courtesy — never break navigation for it */ }
  }
}



/* ---------------- SETUP ---------------- */
let _setupMode = null;
let _setupFocus = null;
function startSetup(mode, focusCat) {
  _setupMode = mode;
  _setupFocus = focusCat || null;
  quizBackTarget = "home";
  $("setupTitle").textContent = mode === "practice" ? "Practice" : "Mock Exam";
  const _setupTerms = termsForPack();
  $("setupSub").textContent = mode === "practice" ? "Pick a topic, or start a mixed set." : `Timed ${_setupTerms.agencyShort}-style ${_setupTerms.examName} — real exam conditions, no feedback until the end.`;
  const list = $("setupList");
  list.innerHTML = "";
  if (mode === "practice") {
    // Daily set is sized to the test date — never an open-bank dump.
    const unmasteredCount = bank.filter((q) => !state.qstats[q.id] || Core.qMastery(state.qstats[q.id]) < 0.8).length;
    let daysLeftPractice = null;
    if (state.settings.testDate) {
      const diffPractice = Core.daysBetweenLocalDates(todayStr(), state.settings.testDate);
      if (diffPractice != null && diffPractice > 0) daysLeftPractice = diffPractice;
    }
    const todaySize = Math.max(5, Math.min(
      Core.recommendedToday({ unmasteredQuestions: Math.max(1, unmasteredCount), daysUntilTest: daysLeftPractice, dailyGoal: Core.clampDailyGoal(state.settings.dailyGoal), riskCount: 0 }) || Core.clampDailyGoal(state.settings.dailyGoal),
      bank.length
    ));
    const items = [
      // "Sized to your test date" only applies once there is a date; without one
      // the same sentence both described and asked for a test date.
      { id: "today", icon: "sparkles", name: "Today's Set", desc: `${todaySize} questions${daysLeftPractice ? ` sized to your test date — ${daysLeftPractice} day${daysLeftPractice === 1 ? "" : "s"} to go` : " — set a test date for a dated plan"} · weak spots first`, action: () => startPractice(pickWeighted(adaptivePool(), todaySize), "Today's Set", "home") },
      // Rows with nothing to drill are disabled rather than silently inert.
      { id: "missed", icon: "target", name: "Missed Questions", desc: missedQuestions().length ? `Re-drill the ${Math.min(todaySize, missedQuestions().length)} you've gotten wrong` : "Nothing missed yet — nice!", disabled: !missedQuestions().length, action: () => { const m = missedQuestions(); if (m.length) startPractice(pickWeighted(m.map(q => ({ q, w: 1 })), Math.min(todaySize, m.length)), "Missed Questions", "home"); } },
      { id: "flagged", icon: "flag", name: "Flagged Questions", desc: Object.keys(state.flagged).length ? `${Object.keys(state.flagged).length} flagged for review` : "Flag questions during practice to build this set", disabled: !Object.keys(state.flagged).length, action: () => { const f = Object.keys(state.flagged).map(id => byId[id]).filter(Boolean); if (f.length) startPractice(shuffle(f).slice(0, 15), "Flagged Questions", "home"); } },
      { id: "marathon", icon: "infinity", name: "Marathon Mode", desc: `${bank.length} questions — the full bank in one run · anything you miss comes back until you've seen it through`, action: () => startMarathon() },
    ];
    const stateQuestions = bank.filter(q => Array.isArray(q.jurisdiction) && q.jurisdiction.includes(state.settings.statePack));
    if (stateQuestions.length) {
      const pack = Packs.STATE_PACKS[state.settings.statePack];
      const terms = termsForPack();
      const packBp = BLUEPRINTS[state.settings.statePack];
      const depth = packBp ? Core.packDepthNotice(stateQuestions.length, packBp.questionCount) : null;
      items.splice(1, 0, {
        id: "state-rules", icon: "scale", name: `${pack.name} · ${terms.rulesLabel}`,
        desc: `${stateQuestions.length} jurisdiction-specific questions · every answer cites ${terms.sourceLabel}` +
          (depth && depth.thin ? ` · ${depth.short}` : ""),
        action: () => startPractice(shuffle(stateQuestions), terms.rulesLabel, "home"),
      });
    }
    Object.entries(CATEGORIES).forEach(([id, c]) => {
      items.push({
        id, icon: c.icon, name: c.name, desc: c.desc,
        action: () => startPractice(shuffle(catQ(id)).slice(0, 10), c.name, "home"),
      });
    });
    items.forEach(it => list.appendChild(setupRow(it)));
  } else {
    const items = [];
    // Official Simulation first: the mock that looks like the real test —
    // same count, same time limit, same pass mark. Generic lengths are extras.
    const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : "generic";
    const bp = BLUEPRINTS[packId];
    if (bp) {
      const availability = Core.officialExamAvailability(bank, bp);
      if (availability.full) {
        const ownCount = packId === "generic" ? 0
          : bank.filter((q) => Array.isArray(q.jurisdiction) && q.jurisdiction.includes(packId)).length;
        const depth = packId === "generic" ? null : Core.packDepthNotice(ownCount, bp.questionCount);
        items.push({
          id: "official", icon: "grad", name: bp.label,
          desc: `${bp.questionCount} questions · pass ${bp.minCorrect}/${bp.questionCount} (official threshold) · ${bp.timeLimitMin ? bp.timeLimitMin + "-min limit" : `${Core.timeLimitSecs(bp.questionCount) / 60}-min pacing`} · feedback at end` +
            (depth && depth.thin ? ` · includes ${ownCount} state-specific` : ""),
          action: () => startOfficialExam(packId),
        });
      } else {
        items.push({
          id: "official-preview", icon: "grad",
          name: `${bp.label.replace(/ simulation$/i, "")} practice preview`,
          desc: `${availability.available} unique questions available · full official-length simulation needs ${availability.required} · not scored as an official test`,
          action: () => startOfficialPreview(packId),
        });
      }
    }
    // Test-day simulation: where hazard perception is a scored section, the
    // real test is theory + hazard in one sitting — training them separately
    // never rehearses the combined pressure. Gated on a full official bank.
    if (bp && Core.officialExamAvailability(bank, bp).full && hazardInfoForPack(packId).includedInExam) {
      // Pre-sim gate: advisory only — sittings are unlimited, so this never
      // blocks, but tapping through with failing evidence wastes an hour and
      // stings. The verdict shows inline; the confirm names the fix.
      const gate = Core.simGate({ readinessPct: Math.round(readiness() * 100), exams: state.exams });
      items.push({
        id: "test-day", icon: "flag", name: "Test-day simulation",
        desc: `${bp.questionCount} theory + ${Core.SIM_HAZARD_CLIPS} hazard clips, one combined result · hazard bar scaled from the official 44/75 · original scenarios, not DVSA clips` +
          (gate.warn ? ` · ⚠ ${gate.lines[0]}` : ""),
        action: () => {
          if (gate.warn) {
            const accepted = confirm(`Not at your best for this yet:\n\u2022 ${gate.lines.join("\n\u2022 ")}\n\nSit the full simulation anyway? (Cancel stays here — the drill below trains the miss first.)`);
            // Gate analytics: warn/accept/dismiss, local only. Answers whether
            // the gate redirects preparation or just gets tapped through.
            state.simGateEvents = (Array.isArray(state.simGateEvents) ? state.simGateEvents : [])
              .concat([{ date: Date.now(), lines: gate.lines.slice(0, 4), accepted }]).slice(-50);
            save();
            if (!accepted) return;
          }
          startTestDaySim();
        },
      });
      // The dismiss lands on the FIX, not just the shelf: a repeat hazard
      // miss gets a hazard tune-up row; low theory readiness or a repeat
      // theory miss gets the coach's targeted drill. The dialog promises
      // "the drill below" — it is here, above the generic extras.
      if (gate.warn) {
        const trend = Core.simTrend(state.exams);
        if (trend && trend.repeatMiss === "hazard") {
          items.push({
            id: "hazard-tuneup", icon: "eye", name: "Hazard tune-up",
            desc: "Hazard is the repeat miss across sittings — train it, then sit the whole simulation again",
            action: () => hzStartGame(), // same entry as the home card, not a bare view switch
          });
        }
        if (Math.round(readiness() * 100) < Core.SIM_GATE_THEORY_FLOOR || (trend && trend.repeatMiss === "theory")) {
          items.push({
            id: "gate-drill", icon: "target", name: "Targeted drill",
            desc: "The coach's recommended session for your weakest evidence right now — faster than an hour-long mock",
            action: () => startCoachSession(),
          });
        }
      }
    }
    items.push(
      { id: "weak", icon: "target", name: "Weak Topics Exam", desc: "20 questions weighted toward your lowest categories (extra practice)", action: () => startExam(20, true) },
      { id: "quick", icon: "zap", name: "Quick Check — 10 questions", desc: `5-minute diagnostic across your selected ${termsForPack().examName} pool (extra practice)`, action: () => startExam(10) },
    );
    items.forEach(it => list.appendChild(setupRow(it)));
    if (!bp) {
      const note = document.createElement("p");
      note.className = "setting-note";
      const terms = termsForPack(packId);
      note.textContent = `Pick your ${terms.regionLabel} pack first (Settings → "Your jurisdiction pack") — the mock exam then matches that test's published count, time and pass mark.`;
      list.appendChild(note);
    } else {
      const notes = document.createElement("p");
      notes.className = "setting-note";
      notes.textContent = bp.notes;
      list.appendChild(notes);
    }
  }
  showView("setup");
}
function setupRow(it) {
  const b = document.createElement("button");
  b.className = "setup-row card" + (it.disabled ? " is-disabled" : "");
  /* No chevron on an empty set: an arrow promises a screen that the row cannot
     open. The native disabled attribute also removes it from the tab order. */
  b.innerHTML = `<span class="setup-ico">${icon(it.icon, 19)}</span><div><div class="setup-name">${it.name}</div><div class="setup-desc">${it.desc}</div></div>${it.disabled ? "" : `<span class="chev">${icon("chevron-right", 16)}</span>`}`;
  if (it.disabled) { b.disabled = true; b.setAttribute("aria-disabled", "true"); return b; }
  on(b, "click", it.action);
  return b;
}

/* ---------------- QUIZ ENGINE ---------------- */
let session = null;
/* Abandoned-session resume: a crash, reload or early exit no longer loses a
 * mock. Snapshots persist on every answer and are validated on boot; sims
 * are excluded because a sitting only counts if both parts finish. */
const RESUME_KEY = "roadready.session.v1";
let pendingResume = null;
function resumeStore() {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch { return null; }
}
function snapshotSession() {
  if (!session || session.finished || session.sim) return null;
  if (!Array.isArray(session.questions) || !session.questions.length) return null;
  if (session.i >= session.questions.length) return null;
  return Core.buildResumeSnapshot({
    mode: session.mode, label: session.label, backTo: quizBackTarget,
    pack: state.settings.statePack, tag: session.tag, marathon: session.marathon,
    official: session.official, blueprintId: session.official && session.blueprint ? state.settings.statePack : undefined,
    qids: session.questions.map((q) => q.id), i: session.i,
    baseCount: session.baseCount || session.questions.length,
    skipped: session.skipped || 0,
    answers: (session.answers || []).map((a) => ({ qid: a.qid, picked: a.picked, right: a.right })),
    // The interval ticks are throttled in background tabs, so session.timeLeft
    // can be minutes behind the wall clock. Derive from the live end timestamp
    // at write time when one exists; beginQuiz persists before endTs is set, so
    // keep the stored value as the fallback for that one case.
    timeLeft: session.mode === "exam"
      ? (Number.isFinite(session.endTs) && session.endTs > 0
        ? Core.examTimeLeftSecs(session.endTs, Date.now())
        : session.timeLeft)
      : null, savedAt: Date.now(),
  });
}
function persistSession() {
  const store = resumeStore();
  if (!store) return;
  try {
    const snap = snapshotSession();
    if (snap) store.setItem(RESUME_KEY, JSON.stringify(snap));
    else store.removeItem(RESUME_KEY);
  } catch { /* resume is a courtesy — never break study for it */ }
}
function clearResume() {
  pendingResume = null;
  const store = resumeStore();
  if (!store) return;
  try { store.removeItem(RESUME_KEY); } catch { /* ignore */ }
  try { renderResumeBanner(); } catch { /* home may not be rendered yet */ }
}
function loadPendingResume() {
  const store = resumeStore();
  if (!store) return;
  let raw;
  try { raw = store.getItem(RESUME_KEY); } catch { return; }
  if (!raw) return;
  const r = Core.parseResumeSnapshot(raw, {
    pack: state.settings.statePack, nowMs: Date.now(),
    resolve: (id) => !!byId[id],
  });
  if (r.ok) pendingResume = r.snapshot;
  else { try { store.removeItem(RESUME_KEY); } catch { /* ignore */ } }
}
/* persistSession() runs from recordAnswer BEFORE the quiz advances its index,
 * so a snapshot can point at the question that was just answered. Advance past
 * any answered question at or after the restored index. Count answers per qid
 * so a requeued copy (Marathon / skip) is not mistaken for an answered one:
 * one answer consumes one occurrence of that qid in the queue. */
function resumeIndexAfterAnswers(qids, answers, i) {
  const remaining = new Map();
  for (const a of answers) remaining.set(a.qid, (remaining.get(a.qid) || 0) + 1);
  const take = (qid) => {
    const n = remaining.get(qid) || 0;
    if (n <= 0) return false;
    remaining.set(qid, n - 1);
    return true;
  };
  // Answers recorded before the restored index belong to questions already
  // passed. Consume those first so a later requeued copy survives.
  for (let k = 0; k < i && k < qids.length; k++) take(qids[k]);
  let j = i;
  while (j < qids.length && take(qids[j])) j++;
  return j;
}
function resumeSnapshot() {
  if (!pendingResume) return;
  const snap = pendingResume;
  const qs = snap.qids.map((id) => byId[id]).filter(Boolean);
  if (!qs.length || snap.i >= qs.length) { clearResume(); return; }
  let blueprint = null;
  if (snap.official && snap.blueprintId && BLUEPRINTS[snap.blueprintId]) blueprint = BLUEPRINTS[snap.blueprintId];
  quizBackTarget = snap.backTo || "home";
  const restored = snap.answers.filter((a) => byId[a.qid]).map((a) => ({ qid: a.qid, picked: a.picked, right: !!a.right }));
  // Don't replay a question that was already answered when the snapshot was
  // written — answering it again would double-count stats, XP and streak.
  const i = resumeIndexAfterAnswers(qs.map((q) => q.id), restored, Math.min(snap.i, qs.length - 1));
  if (i >= qs.length) { clearResume(); return; }
  // A saved mock must not regain the minutes spent away from the tab. The
  // wall-clock gap between saving and resuming counts against the sitting; a
  // snapshot old enough to have expired submits immediately with no answers
  // added beyond the ones already recorded.
  const savedLeft = snap.timeLeft != null ? snap.timeLeft : Core.timeLimitSecs(qs.length);
  const remaining = snap.mode === "exam"
    ? Core.resumeTimeLeftSecs(savedLeft, snap.savedAt, Date.now())
    : undefined;
  session = {
    mode: snap.mode, label: snap.label, tag: snap.tag,
    questions: qs, i, correct: restored.filter((a) => a.right).length,
    answers: restored,
    timeLeft: remaining,
    endTs: 0, timerId: null, marathon: !!snap.marathon,
    skipped: snap.skipped || 0,
    baseCount: snap.baseCount || qs.length,
    requeued: {}, official: !!blueprint, blueprint,
    resumed: true,
  };
  pendingResume = null;
  beginQuiz();
  if (snap.mode === "exam" && remaining <= 0) finishSession(true);
}
function renderResumeBanner() {
  const host = document.getElementById("resumeBanner");
  if (!host) return;
  const snap = pendingResume;
  const activeLive = session && !session.finished && Array.isArray(session.questions) && session.i < session.questions.length;
  if (!snap || activeLive) { host.hidden = true; host.replaceChildren(); return; }
  host.hidden = false;
  host.replaceChildren();
  const box = document.createElement("div");
  box.className = "resume-box";
  const text = document.createElement("div");
  text.className = "resume-text";
  const done = snap.answers.length;
  const total = snap.qids.length;
  text.textContent = `Unfinished ${snap.mode === "exam" ? "mock exam" : "practice"} — ${snap.label} · ${done}/${total} answered. Pick up where you left off?`;
  const row = document.createElement("div");
  row.className = "resume-actions";
  const go = document.createElement("button");
  go.type = "button";
  go.className = "btn primary";
  go.textContent = "Resume";
  go.addEventListener("click", resumeSnapshot);
  const no = document.createElement("button");
  no.type = "button";
  no.className = "btn ghost";
  no.textContent = "Discard";
  no.addEventListener("click", clearResume);
  row.append(go, no);
  box.append(text, row);
  host.appendChild(box);
}
/* Test-day simulation staging: the banked Part 1 (theory) result waits here
 * while the hazard section runs. Nothing is logged, awarded or shown until
 * both parts report back — a sitting only counts if you finish it. */
let simTheory = null;
let simStartedAt = 0;

/**
 * Launch the drill the Adaptive Coach recommended. Each recommendation type
 * maps to a concrete question set — never a generic "practise more". The
 * misconception types prefer concept variants (fresh questions of the same
 * concept) so the RULE is re-tested rather than the question replayed.
 */
function startCoachSession() {
  const plan = Coach.recommend({
    bank,
    qstats: state.qstats,
    exams: state.exams,
    daily: state.daily,
    misconceptions: state.misconceptions,
    categories: CATEGORIES,
    testDate: validTestDate() ? state.settings.testDate : "",
    today: todayStr(),
    nowMs: Date.now(),
    // Hazard perception is a scored section in some jurisdictions; the plan
    // must be able to recommend it there and must ignore it elsewhere.
    hazardPerception: hazardInfoForPack(),
    hazardLog: state.hazardLog,
    hazardCategoryOf: (name) => (HZ_SCENARIOS.find((s) => s.name === name) || {}).category || null,
    hazardCategoryLabel: (cat) => (HazardScenarios && HazardScenarios.categoryLabel
      ? HazardScenarios.categoryLabel(cat) : cat),
    terminology: termsForPack(),
  });
  const r = plan.primary;
  if (!r) { startPractice(pickWeighted(adaptivePool(), 10), "Today's Plan", "home"); return; }
  // Hazard entry is the module start, not a bare view switch: showView alone
  // renders the section shell with no run (no intro, no scenario, nothing to
  // press). The home "Practise hazards" action lands here too, so a fresh
  // GB profile used to open a dead screen from its own Today Plan.
  if (r.type === Coach.REC_TYPES.HAZARD_TRAINING) { hzStartGame(); return; }
  if (r.type === Coach.REC_TYPES.TAKE_MOCK) {
    const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : null;
    if (packId && BLUEPRINTS[packId]) { startOfficialExam(packId); return; }
    startSetup("exam");
    return;
  }
  const missedIds = new Set(missedQuestions().map((q) => q.id));
  let qs = [];
  if (r.drillKind === "due-review" && Array.isArray(r.drillIds) && r.drillIds.length) {
    // Due-review sessions lead with the due questions THEMSELVES — the plan
    // promised these exact questions, and answering one is what reschedules
    // it. Concept variants follow; the final shuffle interleaves, so leading
    // here guarantees inclusion, not position.
    for (const id of r.drillIds) {
      const q = byId[id];
      if (q && !qs.includes(q)) qs.push(q);
      if (qs.length >= r.questionCount) break;
    }
  }
  for (const key of r.conceptKeys) {
    for (const id of Coach.drillIdsForConcept(key, bank, state.qstats, missedIds)) {
      const q = byId[id];
      if (q && !qs.includes(q)) qs.push(q);
    }
    if (qs.length >= r.questionCount) break;
  }
  if (r.type === Coach.REC_TYPES.BUILD_COVERAGE) {
    // coverage work is unseen-first: prefer questions never attempted
    const unseen = bank.filter((q) => !state.qstats[q.id] || !state.qstats[q.id].seen);
    qs = shuffle(unseen).concat(shuffle(qs.filter((q) => !unseen.includes(q))));
  }
  if (qs.length < r.questionCount) {
    const pad = pickWeighted(adaptivePool().filter((p) => !qs.includes(p.q)), r.questionCount - qs.length);
    qs = qs.concat(pad);
  }
  qs = qs.slice(0, Math.max(1, r.questionCount || 10));
  // Learning evidence — ONE event per session (start records the before
  // signals; finishSession closes it with after signals under the same
  // sessionId). The intervention key comes from the shared vocabulary in
  // js/core.js so producers, the evidence engine and the coach ranking all
  // speak the same language.
  const evidenceSessionId = `ev-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  if (Evidence) {
    const before = {
      conceptMastery: r.evidence && r.evidence.length && r.evidence[0].mastery != null ? r.evidence[0].mastery : null,
      accuracy: r.evidence && r.evidence.length && r.evidence[0].accuracy != null ? r.evidence[0].accuracy : null,
      misconceptions: Coach.activeMisconceptions(state.misconceptions).length,
      overdue: (r.evidence || []).reduce((t, e) => t + (e.overdue || 0), 0),
    };
    state.coachEvents = Evidence.recordRecommendation(state.coachEvents, {
      sessionId: evidenceSessionId,
      type: r.type,
      intervention: Core.interventionFor(r.type, r.escalated === true),
      followed: true, // the learner STARTED the recommended work (completion
                      // is measured by the closing event's during/after block)
      kind: r.type === Coach.REC_TYPES.TAKE_MOCK ? "mock" : r.type === Coach.REC_TYPES.REVIEW_OVERDUE ? "review" : "practice",
      conceptKeys: r.conceptKeys,
      jurisdiction: state.settings.statePack,
      before,
    }, Date.now());
    save();
  }
  session = {
    mode: "practice", label: r.title, questions: shuffle(qs), i: 0, correct: 0,
    answers: [], endTs: 0, timerId: null, marathon: false, requeued: {},
    evidenceSessionId, // lets finishSession close the evidence loop
  };
  quizBackTarget = "home";
  beginQuiz();
}

/* Quick-start baseline: up to 8 questions spread across topics for a fresh
   learner. Practice-mode so every answer seeds mastery immediately — the
   next Today Plan render is personal instead of generic. Falls back to the
   bank head when the bank is smaller than the baseline. */
function startBaseline() {
  const set = Core.buildBaselineSet(bank, Core.BASELINE_DEFAULT_N || 8);
  const qs = shuffle(set.length ? set : bank.slice(0, Core.BASELINE_DEFAULT_N || 8));
  if (!qs.length) return;
  startPractice(qs, "Starting check", "home");
}
function startPractice(questions, label, backTo, marathon) {
  if (!questions.length) return;
  quizBackTarget = backTo || "home";
  session = { mode: "practice", label, questions, i: 0, correct: 0, answers: [], endTs: 0, timerId: null, marathon: !!marathon, requeued: {} };
  beginQuiz();
}
/* Marathon Mode: the full active-jurisdiction bank in one run. Missed
   questions are requeued by the quiz UI until answered correctly, and the
   "Marathoner" achievement fires at 100+ answers in the session. */
function startMarathon() {
  if (!bank.length) return;
  startPractice(shuffle(bank.slice()), "Marathon — full bank", "setup", true);
}
function startExam(n, weakBias) {
  quizBackTarget = "home";
  // Blueprint-stratified assembly: every mock mirrors the real test's topic
  // mix; weakBias reserves ~60% of seats for your three weakest topics.
  const qs = Core.assembleExam({
    bank, n, qstats: state.qstats, flags: state.flagged, weakBias,
    samplingMode: "adaptive",
    recentlySeen: state.qstats,
  });
  session = { mode: "exam", label: n >= 40 ? "Full Test" : n > 12 ? "Mock Exam" : "Quick Check", questions: qs, i: 0, correct: 0, answers: [], timeLeft: Core.timeLimitSecs(qs.length), endTs: 0, timerId: null };
  beginQuiz();
}

/* Incomplete jurisdiction banks get a clearly non-official practice preview.
   Never award an official-standard pass until enough UNIQUE questions exist
   to assemble the jurisdiction's full published question count. */
function startOfficialPreview(packId) {
  const bp = BLUEPRINTS[packId];
  if (!bp) return;
  const availability = Core.officialExamAvailability(bank, bp);
  if (!availability.available) return;
  const qs = Core.assembleExam({
    bank,
    n: availability.available,
    samplingMode: "representative",
    weights: bp.topicWeights,
    caseStudySeats: bp.caseStudySeats || 0,
  });
  toast(
    "Practice preview",
    `${availability.available}/${availability.required} unique questions available. This is not an official-length mock.`,
    "grad"
  );
  startPractice(qs, `${bp.label.replace(/ simulation$/i, "")} practice preview`, "setup");
}

/* Official Simulation — locked to the jurisdiction's real exam parameters.
   Pool: universal + this state's questions only. Feedback stays hidden until
   the end; pass bar and pacing come from EXAM_BLUEPRINTS, not settings. */
function startOfficialExam(packId) {
  const bp = BLUEPRINTS[packId];
  if (!bp) return;
  const availability = Core.officialExamAvailability(bank, bp);
  if (!availability.full) {
    startOfficialPreview(packId);
    return;
  }
  quizBackTarget = "home";
  const qs = Core.assembleExam({
    bank, n: bp.questionCount, samplingMode: "representative", weights: bp.topicWeights,
    recentlySeen: state.qstats, caseStudySeats: bp.caseStudySeats || 0,
  });
  session = {
    mode: "exam", official: true, blueprint: bp,
    label: bp.label,
    questions: qs, i: 0, correct: 0, answers: [],
    timeLeft: bp.timeLimitMin ? bp.timeLimitMin * 60 : Core.timeLimitSecs(qs.length),
    endTs: 0, timerId: null,
  };
  beginQuiz();
}
/* Test-day simulation: the real GB sitting is theory + hazard back to back
 * under one verdict. Part 1 reuses the official theory exam verbatim; the
 * finish hook detours into the hazard section instead of grading. Offered
 * only where hazard perception is a scored exam section (see exam setup). */
function startTestDaySim() {
  const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : null;
  const bp = packId && BLUEPRINTS[packId] ? BLUEPRINTS[packId] : null;
  if (!bp || !Core.officialExamAvailability(bank, bp).full) {
    toast("Full bank needed", "The simulation needs the complete official question pool first.", "flag");
    return;
  }
  if (!hazardInfoForPack(packId).includedInExam) return;
  quizBackTarget = "home";
  simTheory = null;
  simStartedAt = Date.now();
  const qs = Core.assembleExam({
    bank, n: bp.questionCount, samplingMode: "representative", weights: bp.topicWeights,
    recentlySeen: state.qstats, caseStudySeats: bp.caseStudySeats || 0,
  });
  session = {
    mode: "exam", official: true, blueprint: bp, sim: true,
    label: "Test-Day Simulation · Part 1 of 2",
    questions: qs, i: 0, correct: 0, answers: [],
    timeLeft: bp.timeLimitMin ? bp.timeLimitMin * 60 : Core.timeLimitSecs(qs.length),
    endTs: 0, timerId: null,
  };
  beginQuiz();
  toast("Part 1 of 2 · Theory", `${bp.questionCount} questions, then hazard perception — one combined result at the end, scores sealed until then.`, "flag");
}
function startSimHazard() {
  const clips = Core.SIM_HAZARD_CLIPS;
  HazardUI.start({
    clips,
    sim: {
      introTitle: "Part 2 of 2 · Hazard perception",
      introBody: `Theory banked — scores stay sealed until the end, like the real test. ${clips} original scenarios, up to ${clips * 5} points; the bar is scaled from the official 44/75.`,
      onComplete: onSimHazardComplete,
      onAbandon: onSimAbandon,
    },
  });
}
function onSimAbandon() {
  simTheory = null;
  toast("Simulation abandoned", "No result recorded — a sitting only counts if you finish both parts.", "flag");
}
function simPanelHTML(t, h, passPts) {
  const row = (name, got, need, ok) =>
    `<div class="result-cat ${ok ? "good" : "bad"}"><span>${name}</span><b>${got}/${need}</b></div>`;
  return `<div class="sim-panel">${row("Theory", t.correct, t.minCorrect, t.correct >= t.minCorrect)}${row("Hazard", h.pts, passPts, h.pts >= passPts)}</div>
    <p class="setting-note">Original scenarios, not DVSA clips. Hazard bar ${passPts}/${h.max} is the official 44/75 scaled to ${Core.SIM_HAZARD_CLIPS} five-point scenarios.</p>`;
}
function onSimHazardComplete(h) {
  const t = simTheory;
  simTheory = null;
  if (!t) { showView("home"); return; }
  const passPts = Core.scaledHazardPass(Core.SIM_HAZARD_CLIPS);
  const v = Core.combinedVerdict(
    { correct: t.correct, total: t.total, minCorrect: t.minCorrect },
    { pts: h.totalPts, max: h.maxScore, passPts });
  const pass = v.pass && t.fullLength;
  state.exams.push({
    date: Date.now(), label: "Test-Day Simulation", pct: v.theoryPct,
    correct: t.correct, total: t.total, pass,
    durationSec: Math.max(0, Math.round((Date.now() - simStartedAt) / 1000)),
    official: true, tag: "test-day",
    theory: { correct: t.correct, total: t.total, minCorrect: t.minCorrect },
    hazard: { pts: h.totalPts, max: h.maxScore, passPts },
    ...examComparisonFields(t.answers),
  });
  if (state.exams.length > Core.MAX_EXAM_HISTORY) state.exams = state.exams.slice(-Core.MAX_EXAM_HISTORY);
  save();
  checkProgressAchievements();
  addXP(Core.xpForExam(pass, t.correct === t.total));
  addXP(h.totalPts * (Core.XP_PER_HAZARD_POINT || 2));
  if (pass) unlock("pass");
  if (h.totalPts >= Math.round(h.maxScore * 0.7)) unlock("hawk");
  const theoryLine = `${t.correct}/${t.total} theory (need ${t.minCorrect})`;
  const hazardLine = `${h.totalPts}/${h.maxScore} hazard (bar ${passPts})`;
  showResults({
    pass, correct: t.correct, total: t.total, timedOut: t.timedOut,
    answers: t.answers,
    title: pass ? "Test-Day PASS" : "Not yet — test day",
    sub: pass
      ? `${theoryLine} · ${hazardLine}. Both bars cleared in one sitting — that is the real test, rehearsed.`
      : `${theoryLine} · ${hazardLine}. The miss is ${!v.theoryPass && !v.hazardPass ? "on both sections — train both, then sit the whole simulation again" : !v.theoryPass ? "theory — train it, then sit the whole simulation again" : "hazard perception — train it, then sit the whole simulation again"}.`,
    extraHTML: simPanelHTML(t, { pts: h.totalPts, max: h.maxScore }, passPts),
  });
}
function beginQuiz() {
  // Freeze the promised set size before any repair question can be appended.
  // The results summary counts against this, not against the grown queue.
  if (session && !session.baseCount) session.baseCount = session.questions.length;
  // Session-over-session delta: remember the state the session started from,
  // so the Today Plan can say what the last session changed and the results
  // summary can report the session's coverage movement. A resumed session
  // keeps the snapshot its original start wrote.
  if (session && !session.resumed && Coach && state && state.coach) {
    state.coach.lastSnapshot = Coach.buildSnapshot({
      bank, qstats: state.qstats, misconceptions: state.misconceptions, nowMs: Date.now(),
      lastMockPct: state.exams.length ? state.exams[state.exams.length - 1].pct : null,
      questionsAnswered: state.answered,
    });
    save();
  }
  persistSession();
  $("qTimer").hidden = session.mode !== "exam";
  $("btnFlag").hidden = false;
  $("btnReport").hidden = false;
  $("btnQuit").textContent = session.mode === "exam" ? "Submit" : "End";
  if (session.mode === "exam") {
    clearInterval(session.timerId);
    // The interval only drives redraws; the clock itself is wall-clock based,
    // so a throttled background tab cannot stretch the sitting's time limit.
    session.endTs = Date.now() + Math.max(0, session.timeLeft) * 1000;
    session.timerId = setInterval(tickTimer, 1000);
    renderTimer();
  }
  renderQuiz();
  showView("quiz");
}
let tickCount = 0;
function tickTimer() {
  session.timeLeft = Number.isFinite(session.endTs)
    ? Core.examTimeLeftSecs(session.endTs, Date.now())
    : Math.max(0, session.timeLeft - 1);
  renderTimer();
  if (++tickCount % 10 === 0) persistSession();
  if (session.timeLeft <= 0) finishSession(true);
}
function escapeHTML(s) { return Format.escapeHTML ? Format.escapeHTML(s) : s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

function sourceCitationHTML(q) {
  const c = Packs.citationForQuestion(q);
  if (!c) return "";
  const checked = c.verified ? ` · checked ${c.verified}` : "";
  // composite sources cite many documents and may have no single URL
  if (!c.url) return `<span class="source-link">${escapeHTML(c.label)}: ${escapeHTML(c.detail)}${escapeHTML(checked)}</span>`;
  return `<a class="source-link" href="${escapeHTML(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(c.label)}: ${escapeHTML(c.detail)}${escapeHTML(checked)} ↗</a>`;
}

/* Quiz rendering + answer feedback live in js/quiz-ui.js; this file keeps the
 * session lifecycle (start/finish/scoring). */
function renderTimer() { if (QuizUI) QuizUI.renderTimer(); }
function renderQuiz() { if (QuizUI) QuizUI.renderQuiz(); }

function recordAnswer(q, right) {
  if (!session || session.finished) return;
  // The quiz UI pushes the answer entry immediately before calling us. Tag it
  // with the index it was recorded at so a repeated call for the same question
  // (a duplicate event or a stale resumed index) cannot double-count stats,
  // XP or streak. A genuine re-attempt of a requeued question arrives as a new
  // entry at a different index and is still recorded.
  const entry = session.answers.length ? session.answers[session.answers.length - 1] : null;
  if (entry && entry.qid === q.id && entry.recordedAt === session.i) return;
  if (entry && entry.qid === q.id) entry.recordedAt = session.i;
  const now = Date.now();
  const s = state.qstats[q.id] || (state.qstats[q.id] = { seen: 0, correct: 0, wrong: 0 });
  s.seen++; right ? s.correct++ : s.wrong++;
  s.lastSeen = now;
  if (!right) s.lastWrong = now;
  // Spaced-retrieval evidence: the distinct days this question was answered
  // correctly, so concept mastery can distinguish "once" from "across days".
  Core.noteRetrieval(s, right, now);
  s.sched = Core.reviewSched(s.sched, right, now);   // weak-topic resurfacing
  // Misconception ledger: wrong answers open/escalate a concept case in every
  // mode (practice AND mock); correct answers are repair evidence — one lucky
  // repeat of the same question proves nothing, a variant does (see Coach).
  const conceptKey = Core.conceptKeyOf(q);
  if (right) {
    if (state.misconceptions[conceptKey]) {
      state.misconceptions = Coach.noteConceptSuccess(state.misconceptions, conceptKey, q.id, now);
    }
  } else {
    state.misconceptions = Coach.recordMisconception(state.misconceptions, conceptKey, q.id, now);
  }
  // Answer fluency: classify against the learner's own response-time distribution.
  const elapsed = session.shownAt ? now - session.shownAt : null;
  state.rtSamples = Core.pushRtSample(state.rtSamples, elapsed);
  Core.applyFluency(s, Core.classifyResponse(elapsed, right, Core.rtPercentiles(state.rtSamples)));
  session.shownAt = 0;
  state.answered++; if (right) state.correctCount++;
  state.daily = Core.bumpDaily(state.daily, todayStr());
  persistSession();
  touchStreak();
  addXP(Core.xpForAnswer(right));
  checkProgressAchievements();
  save();
}
/* Practice-only skip. Nothing is recorded — no mastery, XP, streak or answer
 * entry — so a guess can never inflate progress. The question returns once at
 * the end of the set (same one-shot requeue Marathon uses), which keeps the
 * promise that "skip" means "later", not "never". */
function skipQuestion() {
  if (!session || session.finished || session.mode !== "practice" || session.sim) return;
  if (session.answeredCurrent) return;
  const q = session.questions[session.i];
  session.skipped = (session.skipped || 0) + 1;
  if (q && !session.requeued[q.id]) {
    session.requeued[q.id] = true;
    session.questions.push(q);
  }
  session.i++;
  if (session.i >= session.questions.length) { finishSession(); return; }
  persistSession();
  renderQuiz();
  toast("Question skipped", "No answer recorded — it comes back at the end of this set.", "flag");
}

function nextQuestion() {
  if (!session.answeredCurrent) return;
  // Leaving a flagged review restores the unanswered question the learner
  // jumped from; the answer ledger and the timer are untouched.
  if (session.reviewFrom != null) {
    session.i = session.reviewFrom;
    session.reviewFrom = null;
    session.answeredCurrent = false;
    persistSession();
    renderQuiz();
    return;
  }
  session.answeredCurrent = false;
  session.i++;
  if (session.i >= session.questions.length) finishSession();
  else { persistSession(); renderQuiz(); }
}
/* Debrief comparison data stored on each exam row: the next mock's "changes
 * since last mock" reads these back. Same definition as Coach.mockDebrief's
 * repeatedMisconceptions (active misconceptions missed in this sitting) and
 * Core.bankCoverage. */
function examComparisonFields(answers) {
  const bankById = new Map(bank.map((q) => [q.id, q]));
  const missedConcepts = new Set((answers || [])
    .filter((a) => !a.right)
    .map((a) => bankById.get(a.qid))
    .filter(Boolean)
    .map((q) => Core.conceptKeyOf(q)));
  return {
    repeatedMisconceptions: Coach.activeMisconceptions(state.misconceptions)
      .filter((m) => missedConcepts.has(m.key)).length,
    coveragePct: Math.round(Core.bankCoverage(bank, state.qstats) * 100),
  };
}
function finishSession(timedOut) {
  if (!session || session.finished) return;
  session.finished = true;
  try { const st = resumeStore(); if (st) st.removeItem(RESUME_KEY); } catch { /* ignore */ }
  pendingResume = null;
  clearInterval(session.timerId);
  clearTimeout(session.advanceId);
  // Learning evidence: close the loop on a followed coach session — UPDATE the
  // session's single event (same sessionId) with the real outcome signals, so
  // before→after pairs are genuine and one session is never double-counted.
  if (Evidence && session.evidenceSessionId) {
    const answers = session.answers || [];
    const accuracy = answers.length ? answers.filter((a) => a.right).length / answers.length : null;
    const idx = state.coachEvents.findIndex((e) => e && e.sessionId === session.evidenceSessionId);
    if (idx >= 0) {
      const prev = state.coachEvents[idx];
      const during = Object.assign({}, prev.during || {}, {
        accuracy: accuracy == null ? (prev.during || {}).accuracy : accuracy,
      });
      const after = {
        conceptMastery: null, // per-concept mastery is measured by the map at read time
        accuracy: accuracy == null ? null : accuracy,
        misconceptions: Coach.activeMisconceptions(state.misconceptions).length,
        overdue: Coach.conceptDiagnosis(bank, state.qstats, Date.now()).reduce((t, d) => t + d.overdue, 0),
        coveragePct: Math.round(Core.bankCoverage(bank, state.qstats) * 100),
      };
      state.coachEvents = state.coachEvents.slice();
      state.coachEvents[idx] = Object.assign({}, prev, { during, after });
      save();
    }
    session.evidenceSessionId = null;
  }
  if (session.mode === "exam") {
    // Test-day Part 1: bank the theory result WITHOUT logging, XP, unlocks or
    // a results screen — then hand the sitting to the hazard section. The
    // per-question learning evidence above already recorded; everything
    // verdict-shaped waits for Part 2.
    if (session.sim) {
      session.questions.forEach(q => {
        if (!session.answers.some(a => a.qid === q.id)) session.answers.push({ qid: q.id, picked: -1, right: false });
      });
      const tTotal = session.questions.length;
      const tCorrect = session.answers.filter(a => a.right).length;
      const tBp = session.official ? session.blueprint : null;
      simTheory = {
        correct: tCorrect, total: tTotal,
        minCorrect: tBp ? tBp.minCorrect : Math.ceil(state.settings.passMark * tTotal),
        fullLength: !tBp || tTotal === tBp.questionCount,
        answers: session.answers.map(a => ({ ...a })), timedOut: !!timedOut,
      };
      stopSpeaking();
      startSimHazard();
      return;
    }
    // unanswered questions count as wrong
    session.questions.forEach(q => {
      if (!session.answers.some(a => a.qid === q.id)) session.answers.push({ qid: q.id, picked: -1, right: false });
    });
    const total = session.questions.length;
    const correct = session.answers.filter(a => a.right).length;
    // official simulations grade on the jurisdiction's real pass bar
    const bp = session.official ? session.blueprint : null;
    const passMark = bp ? bp.minCorrect / Math.max(1, bp.questionCount) : state.settings.passMark;
    const g = Core.gradeExam(correct, total, passMark);
    const pass = g.pass && (!bp || total === bp.questionCount);
    const startLimitSecs = bp && bp.timeLimitMin ? bp.timeLimitMin * 60 : Core.timeLimitSecs(total);
    state.exams.push({ date: Date.now(), label: session.label, pct: g.pct, correct, total, pass, durationSec: Core.elapsedExamSecs(startLimitSecs, session.timeLeft), official: !!bp, tag: session.tag || undefined, ...examComparisonFields(session.answers) });
    if (state.exams.length > Core.MAX_EXAM_HISTORY) state.exams = state.exams.slice(-Core.MAX_EXAM_HISTORY);
    save();
    checkProgressAchievements();
    if (pass) {
      unlock("pass");
      addXP(Core.xpForExam(true, correct === total));
    }
    showResults({
      pass, correct, total, timedOut,
      answers: session.answers,
      title: pass ? (bp ? "Passed — Official Standard" : "Passed") : "Not yet",
      sub: pass
        ? bp
          ? (total < bp.questionCount
            ? `You cleared the ${Math.round(100 * bp.minCorrect / bp.questionCount)}% bar on this ${total}-question starter run. Real test: ${bp.minCorrect} of ${bp.questionCount}. ${bp.notes}`
            : `You met ${bp.label.replace(" Simulation", "")}'s real bar: ${bp.minCorrect} of ${bp.questionCount}. ${bp.notes}`)
          : `You scored above the ${Math.round(state.settings.passMark * 100)}% pass mark. Take another exam to build consistency.`
        : bp
          ? (total < bp.questionCount
            ? `The real ${bp.label.replace(" Simulation", "")} requires ${bp.minCorrect} of ${bp.questionCount} — this starter run covered ${total}. Review your misses and try again.`
            : `The real ${bp.label.replace(" Simulation", "")} requires ${bp.minCorrect} of ${bp.questionCount}. Review your misses and try again.`)
          : `You need ${g.needed} of ${total} to pass. Review your misses and try again — most people pass on a retake.`,
    });
  } else {
    // practice: score only the questions actually answered
    const total = session.answers.length;
    if (!total) { showView(quizBackTarget || "home"); return; }
    const correct = session.answers.filter(a => a.right).length;
    // Requeued skips grow the queue, so "ended early" must not be inferred
    // from the queue length once anything was skipped — say "skipped" instead.
    const skipped = session.skipped || 0;
    const early = !skipped && total < session.questions.length;
    const skipNote = skipped ? ` ${skipped} question${skipped === 1 ? "" : "s"} skipped — no answer recorded.` : "";
    session.perfectRun = correct === total && total >= 10;
    // memory-check answers feed the retention metric
    if (session.tag === "retention" && session.answers.length) {
      state.study.retentionLog = (state.study.retentionLog || []).concat(
        session.answers.map(a => ({ qid: a.qid, askedAt: Date.now(), right: a.right })));
    }
    if (session.perfectRun) { unlock("perfect"); addXP(20); }
    showResults({
      pass: correct / total >= 0.8, correct, total, timedOut,
      answers: session.answers,
      title: "Session complete",
      sub: `${correct} of ${total} correct.${skipNote}${early ? " (Ended early.)" : ""} ${correct === total ? "Perfect run." : "Review the explanations below."}`,
    });
  }
  stopSpeaking();
}
function toggleFlag() { if (QuizUI) QuizUI.toggleFlag(); }
/* Timed-mock flag review, adapted from the common exam pattern where a
 * flagged question can be revisited before submission. Read-only by design:
 * an exam answer is never recorded twice, and the timer keeps running. */
function jumpToFlagged() {
  if (!session || session.mode !== "exam" || session.reviewFrom != null) return;
  const flagged = state.flagged || {};
  const idx = session.questions.findIndex((q, i) => i < session.i && flagged[q.id]);
  if (idx < 0) {
    toast("No earlier flagged questions", "Flag one, then come back to it before you submit.", "flag");
    return;
  }
  session.reviewFrom = session.i;
  session.i = idx;
  session.answeredCurrent = true;
  renderQuiz();
  const note = $("flagReviewNote");
  if (note) note.hidden = false;
  const next = $("btnNext");
  if (next) { next.disabled = false; next.textContent = `Back to Q ${session.reviewFrom + 1}`; }
}
function openReport() { if (QuizUI) QuizUI.openReport(); }
function saveReport() { if (QuizUI) QuizUI.saveReport(); }
function cancelReport() { if (QuizUI) QuizUI.closeReport(); }

/* ---------------- STATS & CALIBRATION ----------------
 * Rendering and wiring live in js/stats-ui.js; the learning logic stays in
 * core.js / coach.js / mastery.js / evidence.js. This file only orchestrates.
 * (StatsUI itself is declared with the other UI bindings near the top.) */
function renderStats() { if (StatsUI) StatsUI.render(); }
function renderCalibration() { if (StatsUI) StatsUI.renderCalibration(); }
function predictionCalibrationSamples() { return StatsUI ? StatsUI.predictionCalibrationSamples() : []; }
function freezeOfficialPrediction() { return StatsUI ? StatsUI.freezeOfficialPrediction() : null; }
function pendingOutcomePrediction() { return StatsUI ? StatsUI.pendingOutcomePrediction() : null; }
function logOutcome(result) { if (StatsUI) StatsUI.logOutcome(result); }
const CALIBRATION_CONTEXT = () => (StatsUI ? StatsUI.CALIBRATION_CONTEXT() : { jurisdiction: "generic", engineVersion: Core.MASTERY_VERSION });
function buildCalibrationCurve(samples) { return StatsUI ? StatsUI.buildCalibrationCurve(samples) : null; }

/* ---------------- learner study (research) ---------------- */


/* ---------------- HAZARD PERCEPTION ----------------
 * Scenario bank + scene drawing live in js/hazard-scenarios.js; the game UI in
 * js/hazard-ui.js. This file only wires the home card and stats labels. */
const HazardUI = window.RoadReadyHazardUI;
const HazardScenarios = (typeof window !== "undefined" ? window.RoadReadyHazardScenarios : null)
  || (typeof globalThis !== "undefined" ? globalThis.RoadReadyHazardScenarios : null);
const HZ_SCENARIOS = (HazardScenarios && HazardScenarios.scenarios) || [];
if (HazardUI) {
  HazardUI.init({
    Core,
    Scenarios: HazardScenarios,
    getState: () => state,
    save: () => save(),
    showView: (name) => showView(name),
    toast,
    icon,
    addXP,
    unlock,
    checkProgressAchievements,
    hazardInfoForPack: () => hazardInfoForPack(),
    termsForPack: () => termsForPack(),
    renderHome: () => renderHome(),
    escapeHTML,
  });
}
function hzStartGame() { if (HazardUI) HazardUI.start(); }

/* ---------------- theme ---------------- */
function applyTheme() {
  const dark = state.settings.theme === "dark";
  document.documentElement.dataset.theme = state.settings.theme;
  $("btnTheme").innerHTML = icon(dark ? "sun" : "moon", 17);
  // The icon shows the mode you are switching TO, so the accessible name must
  // say that too — the static "Toggle dark mode" contradicted the light-mode
  // state after a toggle.
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  $("btnTheme").setAttribute("aria-label", label);
  $("btnTheme").title = label;
  // The browser chrome (status bar / title bar) follows the active theme's
  // background token: a light-mode learner should not keep a dark bar.
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    const bg = window.getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    if (bg) themeMeta.setAttribute("content", bg);
  }
}

/* ---------------- ONBOARDING ---------------- */
let obStep = 0;
/* Onboarding step 1 (Bevel playbook, 29 Dec 2026): the learner names what is
   holding them back and the card pays the answer off with the real feature
   that solves it. Full copy only — never a promise the app cannot keep. */
const OB_LAST_STEP = 5;
const OB_BLOCKERS = {
  mistakes: { icon: "target", title: "Weaknesses", text: "lists every rule you keep missing, with why the right answer is right — the next set is built from that list." },
  signs: { icon: "layers", title: "Sign flashcards", art: "sign", text: "hand-drawn signs with spaced review, and the pairs you mix up get a side-by-side drill." },
  timing: { icon: "clock", title: "Official mock exam", text: "the same question count, time limit and pass mark as your real test, so the clock stops surprising you." },
  start: { icon: "flag", title: "Daily set", text: (s) => `${s.settings.dailyGoal} questions a day, sized to your test date — start there and the rest follows.` },
};
function initObStatePack() {
  const sel = $("obStatePack");
  if (!sel || sel.dataset.ready === "1") return;
  // The card can be on screen before this runs: js/first-paint.js reveals it
  // during parsing, so the static placeholder is cleared here and replaced
  // with the real jurisdiction list.
  sel.replaceChildren();
  const tree = (Jur.jurisdictionTree) ? Jur.jurisdictionTree({
    STATE_PACKS: Packs.STATE_PACKS,
    EXAM_BLUEPRINTS: BLUEPRINTS,
    SOURCE_REGISTRY: Packs.SOURCE_REGISTRY || {},
  }) : [];
  const addOption = (host, value, text) => {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    host.appendChild(o);
  };
  if (tree.length) {
    for (const c of tree) {
      const g = document.createElement("optgroup");
      const terms = (c.terminology) || {};
      g.label = `${c.name} — ${terms.agencyShort || ""}`.trim();
      if (c.id === "us") addOption(g, "generic", "General U.S. rules (no state yet)");
      for (const r of c.regions || []) addOption(g, r.id, r.name);
      sel.appendChild(g);
    }
  } else {
    addOption(sel, "generic", "General U.S. rules (no state yet)");
    Packs.PACK_IDS.filter((id) => id !== "generic").forEach((id) => {
      addOption(sel, id, Packs.STATE_PACKS[id].name);
    });
  }
  sel.value = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : "generic";
  sel.dataset.ready = "1";
  on(sel, "change", async (e) => {
    const prev = state.settings.statePack;
    if (!(await switchPackWithFeedback(sel, $("obNext")))) { e.target.value = prev; return; }
    const main = $("selStatePack");
    if (main) main.value = state.settings.statePack;
    renderStateFacts();
    renderHome();
    // The hazard row on this same onboarding step derives from the pack —
    // repaint it now so a GB learner sees the scored-section wording before
    // tapping Next, not one step later.
    obRender();
  });
}
/* The first-run card is a modal layer over the app. Without this, the home
   screen behind it stayed in the tab order and the accessibility tree: a
   screen reader user met two visible H1s and could tab into buttons they
   could not see, and skip left focus on a button that had just been hidden. */
function lockAppBehindOnboarding(lock) {
  const app = $("app");
  if (!app) return;
  if (lock) {
    app.setAttribute("inert", "");
    app.setAttribute("aria-hidden", "true");
  } else {
    app.removeAttribute("inert");
    app.removeAttribute("aria-hidden");
  }
}
function focusObStep() {
  try {
    const step = document.querySelector(`.ob-step[data-step="${obStep}"]`);
    const head = step && step.querySelector("h1");
    if (!head) return;
    if (!head.hasAttribute("tabindex")) head.setAttribute("tabindex", "-1");
    head.focus({ preventScroll: true });
  } catch { /* focus is a courtesy — never break first run for it */ }
}
function showOnboarding() {
  const ob = $("onboarding");
  ob.hidden = false;
  obStep = 0;
  hydrateIcons(ob);
  initObStatePack();
  const obSel = $("obStatePack");
  if (obSel) obSel.value = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : "generic";
  const obDate = $("obTestDate");
  if (obDate) {
    obDate.value = state.settings.testDate || "";
    on(obDate, "change", (e) => {
      state.settings.testDate = Core.validIsoDate(e.target.value) ? e.target.value : "";
      save();
      const main = $("inpTestDate");
      if (main) main.value = state.settings.testDate || "";
      renderHome();
    });
  }
  obRender();
  // Focus the visible step first, then lock the app: locking a subtree that
  // still holds focus is what makes browsers drop the aria-hidden attribute.
  focusObStep();
  lockAppBehindOnboarding(true);
  on($("obSkip"), "click", finishOnboarding);
  on($("obNext"), "click", () => {
    if (obStep >= OB_LAST_STEP) finishOnboarding();
    else { obStep++; obRender(); focusObStep(); }
  });
  /** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll("#obBlockers .ob-blocker")).forEach((b) => {
    on(b, "click", () => {
      state.onboarding = { blocker: b.dataset.blocker };
      save();
      obRender();
    });
  });
  on($("obThemeDark"), "click", () => { state.settings.theme = "dark"; save(); applyTheme(); obRender(); });
  on($("obThemeLight"), "click", () => { state.settings.theme = "light"; save(); applyTheme(); obRender(); });
  on($("obTtsOn"), "click", () => { state.settings.tts = true; save(); applyTTS(); obRender(); });
  on($("obTtsOff"), "click", () => { state.settings.tts = false; save(); applyTTS(); obRender(); });
  on($("obReminderOn"), "click", async () => {
    state.settings.reminder.enabled = true;
    save();
    if ("Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch { /* the in-app nudge still works */ }
    }
    if (typeof scheduleReminder === "function") scheduleReminder();
    obRender();
  });
  on($("obReminderOff"), "click", () => {
    state.settings.reminder.enabled = false;
    save();
    if (typeof scheduleReminder === "function") scheduleReminder();
    obRender();
  });
  on($("obReminderTime"), "change", (e) => {
    if (Core.validReminderTime(e.target.value)) { state.settings.reminder.time = e.target.value; save(); }
  });
}
function obRender() {
  const steps = document.querySelectorAll(".ob-step");
  // Name the selected exam in both the visible label and its accessible name.
  // This changes copy only; the learner's entered date stays untouched.
  const examName = (termsForPack(state.settings.statePack) || {}).examName || "knowledge test";
  const dateLabel = `${examName.charAt(0).toUpperCase()}${examName.slice(1)} date`;
  const dateLabelEl = $("obTestDateLabel");
  if (dateLabelEl) dateLabelEl.textContent = dateLabel;
  const dateInput = $("obTestDate");
  if (dateInput) dateInput.setAttribute("aria-label", dateLabel);
  // First-run honesty is jurisdiction-aware: a GB learner's hazard section
  // is scored, not "bonus training" — derive the row from the module, the
  // same source the home card uses, so the two can never disagree.
  const obHz = $("obHazardDesc");
  if (obHz) {
    const hz = hazardInfoForPack(state.settings.statePack);
    obHz.textContent = hz.includedInExam
      ? `A scored section of your theory test${hz.officialFormat ? ` (${hz.officialFormat})` : ""} — train it like the real thing`
      : "Bonus training beyond the written exam — early spotting saves lives";
  }
  /** @type {NodeListOf<HTMLElement>} */(steps).forEach(s => s.classList.toggle("on", +s.dataset.step === obStep));
  document.querySelectorAll("#obDots span").forEach((d, i) => d.classList.toggle("on", i === obStep));
  $("obNext").textContent = obStep >= OB_LAST_STEP ? "Start studying" : obStep === OB_LAST_STEP - 1 ? "Almost done" : "Next";
  const blocker = (state.onboarding && state.onboarding.blocker) || "";
  /** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll("#obBlockers .ob-blocker")).forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.blocker === blocker));
  });
  const payoff = $("obPayoff");
  if (payoff) {
    const def = OB_BLOCKERS[blocker];
    payoff.hidden = !def;
    if (def) {
      const art = $("obPayoffArt");
      if (art) art.innerHTML = def.art === "sign" ? signArt(fcIds()[0], 56) : icon(def.icon, 28);
      const text = $("obPayoffText");
      if (text) text.innerHTML = `<b>${def.title}</b> ${typeof def.text === "function" ? def.text(state) : def.text}`;
    }
  }
  document.querySelectorAll("#obThemeDark, #obThemeLight").forEach(b => {
    const selected = (b.id === "obThemeDark") === (state.settings.theme === "dark");
    b.classList.toggle("sel", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
  const obRemTime = $("obReminderTime");
  if (obRemTime) obRemTime.value = Core.sanitizeReminder(state.settings.reminder).time;
  document.querySelectorAll("#obReminderOn, #obReminderOff").forEach(b => {
    const selected = (b.id === "obReminderOn") === !!state.settings.reminder.enabled;
    b.classList.toggle("sel", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
  document.querySelectorAll("#obTtsOn, #obTtsOff").forEach(b => {
    const selected = (b.id === "obTtsOn") === !!state.settings.tts;
    b.classList.toggle("sel", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
}
async function finishOnboarding() {
  if (state.settings.statePack === "UK" && !Packs.ukLoaded()) {
    try {
      await Packs.ensureUkPack();
      refreshBank();
    } catch {
      toast("Great Britain pack unavailable", "That bank downloads once, on your first online visit — reconnect and pick it again from Settings. Starting with general U.S. rules.", "warn");
      state.settings.statePack = "generic";
    }
  }
  state.onboarded = true;
  const obDate = $("obTestDate");
  if (obDate && Core.validIsoDate(obDate.value)) {
    state.settings.testDate = obDate.value;
    const main = $("inpTestDate");
    if (main) main.value = state.settings.testDate;
  }
  save();
  bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
  lockAppBehindOnboarding(false);
  $("onboarding").hidden = true;
  renderStateFacts();
  renderHome();
  // The closing card took the Skip button with it; put focus back on the
  // screen the learner has just landed on instead of leaving it on <body>.
  try {
    const greeting = $("greeting");
    if (greeting) {
      if (!greeting.hasAttribute("tabindex")) greeting.setAttribute("tabindex", "-1");
      greeting.focus({ preventScroll: true });
    }
  } catch { /* focus is a courtesy — never break first run for it */ }
  const pack = Packs.STATE_PACKS[state.settings.statePack] || Packs.STATE_PACKS.generic;
  const terms = termsForPack();
  const country = countryForPack();
  // First run has no answers yet, so the plan on Home is the starting-level
  // check — the toast must name what is actually on screen ("Today's Set" lives
  // one level down in Practice). Pack names already carry their rules wording,
  // so appending "rules" produced "General U.S. rules rules…".
  const regionName = (country && country.name) || pack.name;
  const rulesName = terms.rulesLabel.replace(/\s+rules$/i, "");
  const nextStep = "Start with your starting-level check.";
  const scopeNote = state.settings.statePack === "generic"
    ? `Studying U.S. rules common to every state. ${nextStep}`
    : pack.includeUniversal === false
      ? `Studying the ${regionName} ${rulesName} for the ${terms.agencyShort} ${terms.examName}. ${nextStep}`
      : `Studying ${pack.name.replace(/\s*\([^)]*\)\s*$/, "")} rules plus common U.S. rules. ${nextStep}`;
  toast("Welcome aboard", scopeNote, "car");
}

/* ---------------- wire up ---------------- */
function init() {
  applyTheme();
  hydrateIcons(document);
  applyTTS();
  // Returning GB learners need the on-demand bank before anything renders
  // counts from it; everyone else boots straight into the cached shell.
  if (state.settings.statePack === "UK" && !Packs.ukLoaded()) {
    showPackLoading();
    Packs.ensureUkPack().then(() => { refreshBank(); hidePackLoading(); initRest(); })
      .catch(() => { hidePackLoading(); showPackLoadError(); initRest(); });
    return;
  }
  initRest();
}
/* Honest loading/error states for the deferred GB bank: the home view names
   what is happening instead of rendering empty counts or hanging. The banner
   is additive — replacing #view-home's innerHTML here would destroy the node
   ids renderHome() writes to on the very next line (a null-textContent
   pageerror), so it only prepends and initRest removes it. */
function showPackLoading() {
  const host = $("view-home");
  if (!host || $("ukLoadingBanner")) return;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  host.classList.add("active");
  const banner = document.createElement("div");
  banner.id = "ukLoadingBanner";
  banner.className = "card";
  const title = document.createElement("h1");
  title.className = "view-title";
  title.textContent = "Loading Great Britain bank…";
  const sub = document.createElement("p");
  sub.className = "view-sub";
  sub.textContent = "Downloading the Highway Code questions for offline study — once, then they stay on your device.";
  banner.append(title, sub);
  host.prepend(banner);
}
function hidePackLoading() {
  const banner = $("ukLoadingBanner");
  if (banner) banner.remove();
}
function showPackLoadError() {
  state.settings.statePack = "generic";
  save();
  bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
  toast("Great Britain pack unavailable", "That bank downloads once, on your first online visit — reconnect and pick it again from Settings. Showing general U.S. rules for now.", "warn");
}
function initRest() {
  initStatePackSelect();
  loadPendingResume();
  renderStateFacts();
  initGuideFinder();
  initInstallPrompt();
  renderHome();
  renderFlashcards();
  if (!state.onboarded) showOnboarding();
  else {
    // js/first-paint.js may have revealed the card during parsing, before the
    // state was known. The app has the last word.
    const ob = $("onboarding");
    if (ob) ob.hidden = true;
  }
  // The card's buttons are wired now. A click that arrived while the app was
  // starting up is replayed against the live handler.
  document.documentElement.dataset.appReady = "1";
  document.dispatchEvent(new Event("roadready:ready"));
  registerServiceWorker();
  initNetPill();
  scheduleReminder();
  maybeStreakRiskToast();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    // A background tab's ticks are throttled: on return, resync a live exam
    // against the wall clock and persist so a close cannot restore time that
    // was really spent while the tab was hidden.
    if (session && !session.finished && session.mode === "exam" &&
        Number.isFinite(session.endTs) && session.endTs > 0) {
      session.timeLeft = Core.examTimeLeftSecs(session.endTs, Date.now());
      renderTimer();
      persistSession();
    }
    scheduleReminder(); maybeStreakRiskToast();
  });

  // read-aloud toggle
  on($("btnTTS"), "click", () => {
    state.settings.tts = !state.settings.tts;
    save(); applyTTS();
    if (state.settings.tts && session) {
      const stem = !$("qCase").hidden ? $("qCase").textContent + " " : "";
      speak(stem + $("qText").textContent);
    }
    else stopSpeaking();
  });

  // hazard perception: #fcHazard starts the training; the module owns #hzSlow,
  // #hzQuit and the Space key handler once rendered.
  on($("fcHazard"), "click", hzStartGame);

  on($("btnTheme"), "click", () => {
    state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
    save(); applyTheme();
  });
  on($("btnBack"), "click", () => {
    // The sources ledger is reached from the Study Guide, so back returns
    // there rather than to the home screen.
    if ($("view-sources") && $("view-sources").classList.contains("active")) {
      renderStateFacts();
      showView("guide");
      return;
    }
    const leavingExam = Boolean(session && !session.finished && session.mode === "exam");
    if (leavingExam && !confirm("Leave the exam? You can resume it later from Home.")) return;
    if (session && !session.finished) persistSession();
    if (session && session.timerId) clearInterval(session.timerId);
    if (leavingExam) {
      // The confirm promised "resume later from Home". A still-live session
      // would keep renderResumeBanner hidden, so release it and surface the
      // snapshot just written as the resume entry point on Home.
      session = null;
      loadPendingResume();
    }
    renderHome();
    showView(quizBackTarget || "home");
  });
  on($("btnNext"), "click", nextQuestion);
  on($("btnSkip"), "click", skipQuestion);
  on($("btnQuit"), "click", () => {
    if (!session) return showView("home");
    // Exam submissions are sealed and score-bearing, so they still ask first.
    // Practice does not: "End" is the ordinary way out of a set, ending it
    // discards nothing (every answer is already logged, and the results screen
    // says how many questions went unattempted), and a native confirm here
    // turned the main exit into a dialog a learner could get stuck behind.
    if (session.mode === "exam") {
      if (!confirm(session.sim
        ? "Submit Part 1? Scores stay sealed until the hazard section is done."
        : "Submit the exam and see your score now?")) return;
    }
    finishSession();
  });
  window.addEventListener("beforeunload", (e) => {
    if (!session || session.finished) return;
    if (session.answers.length >= session.questions.length) return;
    // Practice auto-saves silently (the Home resume banner brings it back),
    // so only interrupt navigation for a live exam or test-day sim — the one
    // sitting where an accidental close costs a sealed score.
    persistSession();
    if (session.mode !== "exam" && !session.sim) return;
    e.preventDefault();
    e.returnValue = "";
  });
  on($("btnFlag"), "click", toggleFlag);
  on($("btnFlagJump"), "click", jumpToFlagged);
  on($("btnReport"), "click", openReport);
  on($("btnReportSave"), "click", saveReport);
  on($("btnReportCancel"), "click", cancelReport);
  on($("btnAgain"), "click", () => {
    // Post-mock: the primary action is the targeted drill built from the
    // concepts missed — not a blind replay of the same mock.
    if (session && session.sim) { startTestDaySim(); return; }
    if (session && session.lastDrill && session.lastDrill.questions.length) {
      startPractice(shuffle(session.lastDrill.questions), session.lastDrill.label, "home");
      return;
    }
    if (session && session.official && session.blueprint) {
      const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : null;
      if (packId && BLUEPRINTS[packId]) { startOfficialExam(packId); return; }
    }
    if (session && session.mode === "exam") startExam(session.questions.length);
    else startPractice(pickWeighted(adaptivePool(), session ? session.questions.length : 10), "Today's Set", "home");
  });
  on($("btnReviewMissed"), "click", () => { renderReview(); showView("review"); });
  on($("btnHomeR"), "click", () => { renderHome(); showView("home"); });
  on($("btnDrillMissed"), "click", () => {
    const ids = (session && session.lastMissed) || missedQuestions().map(q => q.id);
    const qs = ids.map(id => byId[id]).filter(Boolean);
    if (qs.length) startPractice(shuffle(qs).slice(0, 15), "Missed Questions", "home");
  });

  // nav
  /** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll("#bottomNav button")).forEach(b => {
    on(b, "click", () => {
      const t = b.dataset.nav;
      if (t === "practice") startSetup("practice");
      else if (t === "exam") startSetup("exam");
      else if (t === "flashcards") { renderFlashcards(); showView("flashcards"); }
      else if (t === "guide") { renderStateFacts(); showView("guide"); }
      else if (t === "stats") { renderStats(); showView("stats"); }
      else { renderHome(); showView("home"); }
    });
  });
  // hero quick actions
  on($("qaPractice"), "click", () => startSetup("practice"));
  on($("qaExam"), "click", () => startSetup("exam"));
  on($("qaCards"), "click", () => { renderFlashcards(); showView("flashcards"); });
  on($("qaPractical"), "click", () => { renderPractical(); showView("practical"); });
  on($("qaCommute"), "click", openCommute);
  // The provenance ledger, reached from the Study Guide.
  on($("btnSources"), "click", () => { renderSources(); showView("sources"); });
  if (PracticalUI) {
    PracticalUI.buildForm();
    on($("btnSaveSession"), "click", () => PracticalUI.saveSession());
  }
  on($("qaReview"), "click", () => {
    // The home "Weaknesses" action opens the Weakness Centre — grouped,
    // solvable problems with their own action set — rather than silently
    // starting a drill the learner did not choose.
    renderReview();
    showView("review");
  });
  on($("btnPlanDate"), "click", () => {
    void initAccount();
    showView("settings");
    setTimeout(() => { $("inpTestDate").scrollIntoView({ block: "center" }); $("inpTestDate").focus(); }, 0);
  });
  on($("btnPlanAction"), "click", e => {
    const action = e.currentTarget.dataset.action;
    if (action === "set-date") {
      void initAccount();
      showView("settings");
      setTimeout(() => { $("inpTestDate").scrollIntoView({ block: "center" }); $("inpTestDate").focus(); }, 0);
      return;
    }
    if (action === "review") {
      const missed = missedQuestions();
      const size = Math.min(12, Math.max(4, missed.length));
      if (missed.length) {
        startPractice(pickWeighted(missed.map(q => ({ q, w: 1 })), size), "Test Day Review", "home");
        return;
      }
      startPractice(pickWeighted(adaptivePool(), size), "Test Day Review", "home");
      return;
    }
    if (action === "coach") {
      startCoachSession();
      return;
    }
    if (action === "baseline") {
      startBaseline();
      return;
    }
    if (action === "exam") {
      const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : null;
      if (packId && BLUEPRINTS[packId]) { startOfficialExam(packId); return; }
      startSetup("exam"); return;
    }
    const plan = Core.studyPlan(bank, state.qstats, state.exams, state.daily, state.settings.testDate, todayStr(), Core.clampDailyGoal(state.settings.dailyGoal));
    const size = Math.min(Math.max(plan.dailyTarget, 5), bank.length);
    startPractice(pickWeighted(adaptivePool(), size), "Today's Plan", "home");
    void plan;
  });

  // flashcards — pointer activation stays here; keyboard activation lives in
  // the document-level handler so there is exactly one flip per key press (a
  // second element-level keydown toggled twice and cancelled itself out).
  on($("flashcard"), "click", flipCard);
  on($("btnFcPrev"), "click", () => fcMove(-1));
  on($("btnFcNext"), "click", () => fcMove(1));
  on($("btnFcYes"), "click", () => fcMark(true));
  on($("btnFcNo"), "click", () => fcMark(false));
  on($("btnFcShuffle"), "click", () => { if (FlashcardsUI) FlashcardsUI.shuffleDeck(); });
  on($("btnFcReset"), "click", () => { if (FlashcardsUI) FlashcardsUI.resetDeck(); });

  // settings
  on($("selPassMark"), "change", e => { state.settings.passMark = parseFloat(e.target.value); save(); });
  on($("chkFeedback"), "change", e => { state.settings.feedback = e.target.checked; save(); });
  on($("selDailyGoal"), "change", e => {
    state.settings.dailyGoal = Core.clampDailyGoal(parseInt(e.target.value, 10));
    save(); renderHome();
    toast("Daily goal updated", `Your goal bar now aims for ${state.settings.dailyGoal} questions a day.`, "target");
  });
  on($("chkReminder"), "change", async e => {
    state.settings.reminder.enabled = e.target.checked;
    if (e.target.checked && ("Notification" in window) && Notification.permission === "default") {
      try { await Notification.requestPermission(); }
      catch { /* keep the in-app nudge; permission stays default */ }
    }
    save(); updateReminderNote(); scheduleReminder(); renderHome();
  });
  on($("inpReminderTime"), "change", e => {
    if (Core.validReminderTime(e.target.value)) state.settings.reminder.time = e.target.value;
    save(); updateReminderNote(); scheduleReminder(); renderHome();
  });
  on($("inpTestDate"), "change", e => {
    state.settings.testDate = Core.validIsoDate(e.target.value) ? e.target.value : "";
    save(); renderHome();
    toast(state.settings.testDate ? "Test day plan ready" : "Test date cleared",
      state.settings.testDate ? "Your daily target now adapts to the time remaining." : `Your daily goal is back to ${Core.clampDailyGoal(state.settings.dailyGoal)} questions.`,
      "clock");
  });
  on($("selStatePack"), "change", async e => {
    const prev = state.settings.statePack;
    if (!(await switchPackWithFeedback(e.target, $("btnSettingsDone"), $("statePackNote")))) { e.target.value = prev; return; }
    renderStateFacts();
    renderHome();
    const pack = Packs.STATE_PACKS[e.target.value] || Packs.STATE_PACKS.generic;
    const n = (pack.questions || []).length;
    const terms = termsForPack(e.target.value);
    const country = countryForPack(e.target.value);
    const scopeMsg = pack.includeUniversal === false
      ? `${n} ${terms.rulesLabel} questions · ${country ? country.name : pack.name} only · key rules updated`
      : n ? `${n} jurisdiction-specific questions added · key rules updated` : "Universal questions — confirm local details with official sources.";
    toast("Pack: " + pack.name, scopeMsg, "car");
  });
  on($("btnExport"), "click", exportProgress);
  /* The account probe is deferred to the first Settings visit rather than run at
     boot, so rendering the home screen from cache needs no network at all. */
  on($("btnOpenSettings"), "click", openSettings);
  on($("btnSettingsDone"), "click", () => { renderStats(); showView("stats"); });
  on($("btnOutcomePass"), "click", () => {
    let pending = pendingOutcomePrediction();
    if (!pending) pending = freezeOfficialPrediction();
    if (!confirm(`Freeze this pre-test snapshot (${pending.readinessPct}% readiness, ${pending.coveragePct}% coverage), then log that you PASSED your real test?`)) return;
    logOutcome("pass");
  });
  on($("btnFreezePrediction"), "click", () => {
    if (pendingOutcomePrediction()) {
      toast("Prediction already frozen", "Record your real result when it arrives.", "chart");
      return;
    }
    const p = freezeOfficialPrediction();
    renderCalibration();
    toast("Prediction frozen", `Readiness ${p.readinessPct}% · coverage ${p.coveragePct}% · evidence ${p.evidenceClass}.`, "chart");
  });
  on($("btnStudyJoin"), "click", () => { if (StudyUI) StudyUI.join(); });
  on($("btnDiagnostic"), "click", startDiagnostic);
  on($("btnRetentionProbes"), "click", startRetentionProbes);
  on($("btnStudyExport"), "click", () => { if (StudyUI) StudyUI.exportData(); });
  on($("btnOutcomeFail"), "click", () => {
    let pending = pendingOutcomePrediction();
    if (!pending) pending = freezeOfficialPrediction();
    if (!confirm(`Freeze this pre-test snapshot (${pending.readinessPct}% readiness, ${pending.coveragePct}% coverage), then log that you DID NOT pass?`)) return;
    logOutcome("fail");
  });
  on($("btnImport"), "click", () => $("fileImport").click());
  on($("fileImport"), "change", e => {
    const f = e.target.files && e.target.files[0];
    if (f) importProgress(f);
    e.target.value = "";
  });
  /* ---- local data deletion ----
   *
   * Local-only storage makes the learner the database, so "erase" has to be
   * complete and explicit about its scope. Two behaviours matter:
   *
   *   1. The confirm enumerates what actually goes, not just "progress". A
   *      learner who logged supervised Drive Log sessions is writing real
   *      personal notes, and those must be named before they are destroyed.
   *   2. There is an export-then-erase path, so the destructive action is
   *      never the only way to make room.
   *
   * Sign-out is intentionally NOT a deletion: it ends the account session and
   * leaves this device untouched, which is stated in the settings text so the
   * common misconception is closed rather than merely avoided. */
  function eraseLocalProgress() {
    if (!confirm(
      "Erase ALL of the following from this device? This cannot be undone.\n\n"
      + "• question, mastery and review history\n"
      + "• exam results, mock history and score snapshots\n"
      + "• day streak, study time and XP\n"
      + "• flagged questions and sign-flashcard tracking\n"
      + "• reported question issues\n"
      + "• hazard best score\n"
      + "• outcome journal and pre-test predictions\n"
      + "• Drive Log sessions and instructor notes\n"
      + "• research study participation\n\n"
      + "Export first if you want a copy.")) return;
    const { theme, statePack } = state.settings;
    state = Core.defaultState();
    // Preferences that must survive a wipe so the app still opens correctly;
    // everything else in the previous state is deliberately dropped. Losing
    // the jurisdiction here would silently switch a GB learner to U.S. rules.
    state.settings.theme = theme;
    state.settings.statePack = statePack;
    bank = Packs.filterBankForPack(ALL_QUESTIONS, state.settings.statePack);
    try { clearResume(); } catch { /* ignore */ }
    save(); renderStateFacts(); renderStats(); renderHome(); renderFlashcards();
    alert("Erased. This device now has no study history.");
  }

  on($("btnResetAll"), "click", () => eraseLocalProgress());
  // Export first, then confirm the erase separately. The bundle is serialised
  // before anything is destroyed, so a build failure aborts the whole action
  // rather than leaving someone with neither their data nor a backup.
  on($("btnExportThenReset"), "click", () => {
    let bundle;
    try {
      // Serialising is the part that can genuinely fail (a bad state field, a
      // quota error on a huge history). The browser download afterwards is
      // fire-and-forget, which is why the erase still asks for confirmation.
      bundle = JSON.stringify(Core.exportBundle(state));
      if (!bundle || bundle.length < 2) throw new Error("empty bundle");
    } catch {
      alert("Could not build the backup file, so nothing was erased.");
      return;
    }
    exportProgress();
    if (!confirm("Backup downloaded. Erase all progress on this device now?")) return;
    eraseLocalProgress();
  });

  // keyboard
  document.addEventListener("keydown", e => {
    const active = document.querySelector(".view.active");
    if (!active) return;
    // Never hijack typing. The report form (#repNote textarea, #repKind select)
    // lives inside the quiz view, so without this guard typing "r"/"f" in a
    // note reopened the report pane mid-typing and digits re-answered the
    // question. Modifier combos are browser/OS shortcuts, not quiz controls.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = /** @type {any} */ (e.target);
    const tag = t && t.tagName ? String(t.tagName).toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select" || (t && t.isContentEditable)) return;
    if (active.id === "view-quiz") {
      if (e.key === "Escape" && $("reportPane") && !$("reportPane").hidden) { cancelReport(); return; }
      if (e.key >= "1" && e.key <= "4") {
        const btns = /** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll("#choices .choice"));
        const b = btns[parseInt(e.key, 10) - 1];
        if (b && !session.answeredCurrent) { b.classList.add("picked"); b.click(); }
      } else if (e.key === "Enter") {
        // A focused link or control owns Enter: the feedback source (#fbSource)
        // is a <a target=_blank> that becomes focusable after answering, and
        // hijacking Enter there stole the citation link. Native activation
        // handles these, as it does for the flashcard buttons below.
        if (t && t.closest && t.closest('a,button,[role="button"],select')) return;
        if (!$("btnNext").disabled) nextQuestion();
      }
      else if (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "r" || e.key.toLowerCase() === "s") {
        // A focused control owns these letters, as it owns Enter above and
        // Space in the flashcard/Commute views. Without this guard, typing in
        // the report note's sibling controls or pressing a focused button's
        // letter fired a global shortcut instead of the native action. Letter
        // keys on the card itself still drive the documented shortcuts.
        if (t && t.closest && t.closest('a,button,[role="button"],select,textarea,input')) return;
        const key = e.key.toLowerCase();
        if (key === "f") toggleFlag();
        else if (key === "r") openReport();
        else if (key === "s" && session && session.mode === "practice") skipQuestion();
      }
    } else if (active.id === "view-flashcards") {
      if (e.key === "Enter" || e.key === " ") {
        // A focused button owns Enter/Space: hijacking it here prevented
        // Shuffle, Reset, Next, Know It and Still Learning from working by
        // keyboard. The card itself is a div, so it still flips here.
        if (t && t.closest && t.closest("button")) return;
        e.preventDefault(); flipCard();
      }
      else if (e.key === "ArrowRight") fcMove(1);
      else if (e.key === "ArrowLeft") fcMove(-1);
      else if (e.key.toLowerCase() === "k") fcMark(true);
      else if (e.key.toLowerCase() === "l") fcMark(false);
    } else if (active.id === "view-commute" && CommuteUI) {
      // Hands-free extras for people listening with the phone in a mount:
      // Space play/pause, arrows to skip, Escape to stop.
      if (e.key === " " || e.key === "Spacebar") {
        // A focused control owns Space (native activation). Hijacking it here
        // made Back/Next and every other button in Commute unclickable by
        // keyboard — the same guard the quiz and flashcard views already use.
        if (t && t.closest && t.closest('a,button,[role="button"],select')) return;
        e.preventDefault(); CommuteUI.toggle();
      }
      else if (e.key === "ArrowRight") { e.preventDefault(); CommuteUI.next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); CommuteUI.prev(); }
      else if (e.key === "Escape") CommuteUI.stop();
    }
    // view-hazard keyboard handling lives in js/hazard-ui.js (Space to react)
  });

  showView("home");
  handleLaunchTarget();
}

/* Home-screen shortcuts (manifest.webmanifest) deep-link with ?go=practice /
 * commute / exam. The query is consumed and stripped so a reload, a bookmark
 * or a resumed tab does not silently restart the same screen. Skipped until
 * onboarding is done — a first-run learner should meet the setup questions. */
function handleLaunchTarget() {
  let go;
  try { go = new URLSearchParams(location.search).get("go"); } catch { return; }
  if (!go) return;
  try { history.replaceState(null, "", location.pathname); } catch { /* ignore */ }
  if (!state.onboarded) return;
  if (go === "practice") startSetup("practice");
  else if (go === "exam") startSetup("exam");
  else if (go === "commute") openCommute();
}

/* state pack selector (settings) — one optgroup per shipped country (US + UK) */
function initStatePackSelect() {
  const sel = $("selStatePack");
  if (!sel) return;
  sel.innerHTML = "";
  const tree = (Jur.jurisdictionTree) ? Jur.jurisdictionTree({
    STATE_PACKS: Packs.STATE_PACKS,
    EXAM_BLUEPRINTS: BLUEPRINTS,
    SOURCE_REGISTRY: Packs.SOURCE_REGISTRY || {},
  }) : [];
  if (tree.length) {
    for (const c of tree) {
      const g = document.createElement("optgroup");
      const terms = (c.terminology) || {};
      g.label = `${c.name} — ${terms.agencyShort || ""}`.trim();
      if (c.id === "us") {
        const generic = document.createElement("option");
        generic.value = "generic";
        generic.textContent = "General U.S. rules";
        g.appendChild(generic);
      }
      for (const r of c.regions || []) {
        const o = document.createElement("option");
        o.value = r.id;
        o.textContent = r.name + (r.exam ? ` · ${r.exam.questionCount}q` : "");
        o.dataset.exam = r.exam ? JSON.stringify(r.exam) : "";
        g.appendChild(o);
      }
      sel.appendChild(g);
    }
  } else {
    Packs.PACK_IDS.forEach(id => {
      const o = document.createElement("option");
      o.value = id;
      o.textContent = Packs.STATE_PACKS[id].name;
      sel.appendChild(o);
    });
  }
  sel.value = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : "generic";
}

/* ---------------- RULE FINDER (study-guide search) ---------------- */
// The query is session-local on purpose: searching never touches stored
// state, so there is nothing to persist, export or erase.
let guideQuery = "";
let guideFinderBound = false;
/* The finder previews a handful of matches; the rest stay one click away. A
 * cap that is not named reads as "only 12 questions match" when 161 do — the
 * count is always the real total, and every match is reachable. */
const FINDER_PREVIEW_Q = 12;
const FINDER_PREVIEW_SIGNS = 8;
let guideShowAll = false;
function signCopyFor(id) {
  const s = (typeof SIGNS !== "undefined" && SIGNS[id]) || null;
  if (!s) return { name: "", meaning: "" };
  const alt = s.alt && s.alt[state.settings.statePack];
  return alt ? { name: alt.name || s.name, meaning: alt.meaning || s.meaning } : { name: s.name, meaning: s.meaning };
}
function renderGuideFinder() {
  const input = $("ruleSearch"), meta = $("ruleSearchMeta"), host = $("ruleSearchResults");
  if (!input || !meta || !host) return;
  if (document.activeElement !== input && input.value !== guideQuery) input.value = guideQuery;
  const q = guideQuery.trim();
  if (q.length < 2) { meta.hidden = true; host.replaceChildren(); return; }
  const labelFor = (k) => (Coach && Coach.conceptLabel ? Coach.conceptLabel(k) : k);
  const questions = Core.searchBank(bank, q, { labelFor, limit: 200 });
  const signs = Core.searchSigns(typeof SIGNS !== "undefined" ? SIGNS : {}, q, { limit: 100 });
  meta.hidden = false;
  if (!questions.length && !signs.length) {
    meta.textContent = `No matches for “${q}” in this jurisdiction's bank — try a shorter word like “overtake”, “signal” or “limit”.`;
    host.replaceChildren();
    return;
  }
  const shownQuestions = guideShowAll ? questions : questions.slice(0, FINDER_PREVIEW_Q);
  const shownSigns = guideShowAll ? signs : signs.slice(0, FINDER_PREVIEW_SIGNS);
  const canExpand = questions.length > FINDER_PREVIEW_Q || signs.length > FINDER_PREVIEW_SIGNS;
  const bits = [];
  if (questions.length) bits.push(`${questions.length} question${questions.length === 1 ? "" : "s"}`);
  if (signs.length) bits.push(`${signs.length} sign${signs.length === 1 ? "" : "s"}`);
  if (canExpand && !guideShowAll) {
    // "12 of 161" — the preview length is a display choice, never the truth.
    // Only a type that is actually cut says "of": "8 of 8 signs" is noise.
    const shownBits = [];
    if (questions.length > shownQuestions.length) shownBits.push(`${shownQuestions.length} of ${questions.length} question${questions.length === 1 ? "" : "s"}`);
    else if (questions.length) shownBits.push(`${questions.length} question${questions.length === 1 ? "" : "s"}`);
    if (signs.length > shownSigns.length) shownBits.push(`${shownSigns.length} of ${signs.length} sign${signs.length === 1 ? "" : "s"}`);
    else if (signs.length) shownBits.push(`${signs.length} sign${signs.length === 1 ? "" : "s"}`);
    meta.textContent = `${shownBits.join(" · ")} match “${q}”.`;
  } else {
    meta.textContent = `${bits.join(" · ")} match “${q}”.`;
  }
  host.replaceChildren();
  if (shownQuestions.length) {
    const bar = document.createElement("div");
    bar.className = "finder-bar";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn primary finder-practice";
    // Practice exactly the ranked matches on screen. The button used to say
    // "Practice these 12" while drawing from every match (up to 15), so the
    // set it opened was neither the promised size nor the shown questions.
    const promise = Math.min(15, shownQuestions.length);
    btn.textContent = promise === 1 ? "Practice this question" : `Practice the top ${promise}`;
    on(btn, "click", () => {
      const qs = shownQuestions.slice(0, 15).map(r => r.q);
      if (qs.length) startPractice(shuffle(qs), "Rule search", "guide");
    });
    bar.appendChild(btn);
    host.appendChild(bar);
  }
  if (canExpand) {
    const bar = document.createElement("div");
    bar.className = "finder-bar";
    const more = document.createElement("button");
    more.type = "button";
    more.className = "btn ghost finder-more";
    const total = questions.length + signs.length;
    more.textContent = guideShowAll
      ? `Show fewer results`
      : `Show all ${total} match${total === 1 ? "" : "es"}`;
    more.setAttribute("aria-expanded", String(guideShowAll));
    on(more, "click", () => { guideShowAll = !guideShowAll; renderGuideFinder(); });
    bar.appendChild(more);
    host.appendChild(bar);
  }
  shownSigns.forEach(({ id }) => {
    const copy = signCopyFor(id);
    const card = document.createElement("div");
    card.className = "card finder-sign";
    const art = document.createElement("div");
    art.className = "sign-frame small";
    art.innerHTML = signArt(id, 64);
    const body = document.createElement("div");
    const name = document.createElement("div");
    name.className = "ri-q";
    name.textContent = copy.name;
    const meaning = document.createElement("div");
    meaning.className = "ri-why";
    meaning.textContent = copy.meaning;
    body.append(name, meaning);
    card.append(art, body);
    host.appendChild(card);
  });
  shownQuestions.forEach(({ q: item }) => {
    const card = document.createElement("div");
    card.className = "card finder-item";
    const title = document.createElement("div");
    title.className = "ri-q";
    title.textContent = item.q;
    card.appendChild(title);
    const ans = document.createElement("div");
    ans.className = "ri-a ok";
    ans.textContent = item.choices[item.a];
    card.appendChild(ans);
    const why = document.createElement("div");
    why.className = "ri-why";
    why.textContent = item.why;
    card.appendChild(why);
    const cite = document.createElement("div");
    cite.innerHTML = sourceCitationHTML(item);
    card.appendChild(cite);
    host.appendChild(card);
  });
}
function initGuideFinder() {
  if (guideFinderBound) return;
  const input = $("ruleSearch");
  if (!input) return;
  guideFinderBound = true;
  on(input, "input", () => { guideQuery = input.value; guideShowAll = false; renderGuideFinder(); });
}

/* ---------------- PWA install prompt ---------------- */
// The browser owns the real install flow. Chromium fires beforeinstallprompt
// (deferred here so Settings offers it on the learner's terms); iOS Safari
// never fires it, so iOS gets manual Add-to-Home-Screen steps instead of a
// dead button. Dismissal is session-local: never stored, exported or erased.
/** @type {any} */
let deferredInstallPrompt = null;
let installDismissed = false;
function installPlatform() {
  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  return /iphone|ipad|ipod/i.test(ua) ? "ios" : "other";
}
function installStandalone() {
  try {
    if (typeof window !== "undefined" && window.matchMedia &&
        window.matchMedia("(display-mode: standalone)").matches) return true;
  } catch { /* matchMedia unavailable — fall through to navigator.standalone */ }
  return typeof navigator !== "undefined" && /** @type {any} */ (navigator).standalone === true;
}
function renderInstallRow() {
  const row = $("installRow"), note = $("installNote"), btn = $("btnInstall");
  if (!row || !note || !btn) return;
  const st = Core.installPromptState({
    standalone: installStandalone(),
    hasDeferredPrompt: !!deferredInstallPrompt,
    dismissed: installDismissed,
    platform: installPlatform(),
  });
  row.hidden = !st.visible;
  note.hidden = !st.visible;
  if (!st.visible) return;
  if (st.variant === "ios") {
    btn.hidden = true;
    note.textContent = "On iPhone or iPad: open the Share menu in Safari, then Add to Home Screen. Road Ready then opens fullscreen and studies fully offline.";
  } else {
    btn.hidden = false;
    note.textContent = "Adds Road Ready to your home screen for fullscreen, offline study. Nothing is uploaded — it stays the same on-device app.";
  }
}
function initInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    renderInstallRow();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    renderInstallRow();
  });
  on($("btnInstall"), "click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch { /* outcome unknown — hide either way */ }
    deferredInstallPrompt = null;
    renderInstallRow();
  });
  on($("btnInstallDismiss"), "click", () => {
    installDismissed = true;
    renderInstallRow();
  });
  renderInstallRow();
}

/* study-guide facts card for the selected jurisdiction */
const FACT_LABELS = {
  bacAdult: "Adult BAC limit",
  bacUnder21: "Under-21 limit",
  followDistance: "Following distance",
  rightOnRed: "Right on red",
  schoolBus: "School bus",
};
function renderStateFacts() {
  const host = $("stateFacts");
  if (!host) return;
  const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : "generic";
  const pack = Packs.STATE_PACKS[packId];
  const source = Packs.packSource(packId);
  const country = countryForPack(packId);
  if (Guide && typeof Guide.apply === "function") {
    Guide.apply({ country });
  }
  const n = (pack.questions || []).length;
  const rows = Object.entries(pack.facts).map(([k, v]) => {
    const label = FACT_LABELS[k] || k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());
    return `<div class="fact-row"><span>${label}</span><b>${v}</b></div>`;
  }).join("");
  host.hidden = false;
  renderGuideFinder();
  const note = pack.note || (source ? `Rules and figures are mapped to the ${source.title}. Laws can change, so confirm before test day.` : "");
  host.innerHTML = `
    <h2 class="section-title">${pack.name}</h2>
    <div class="card state-facts-card">
      <p class="state-note">${escapeHTML(note)}</p>
      <div class="facts-grid">${rows}</div>
      ${n ? `<p class="state-qcount">${n} ${packId}-specific questions are included in your practice and exams.</p>` : ""}
      ${source ? `<a class="source-link state-source" href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer">Open ${escapeHTML(source.title)} ↗</a>` : ""}
    </div>`;
}

/* ---------------- CONTENT & SOURCES ----------------
 *
 * The provenance ledger. Every question in the active pack is traced to a
 * named document from the issuing authority, with the date that document was
 * last checked. The report is computed in js/sources.js (pure, unit-tested)
 * and rendered by js/sources-ui.js. */
function renderSources() {
  if (!Sources || !SourcesUI) return;
  const packId = Packs.PACK_IDS.includes(state.settings.statePack) ? state.settings.statePack : "generic";
  const pack = Packs.STATE_PACKS[packId];
  const report = Sources.buildReport({
    bank,
    registry: Packs.SOURCE_REGISTRY,
    packLabel: pack ? pack.name : "this pack",
    maxAgeDays: Packs.VERIFICATION_MAX_AGE_DAYS,
    reportUrl: "https://github.com/henrygoldsmith07-wq/road-ready/issues",
  });
  SourcesUI.render(report);
}

/* PWA: offline-first service worker with explicit update activation.
 *
 * sw.js uses a generated cache version, so any deployed change installs a new
 * worker. When that worker finishes installing we ask it to skip waiting, and
 * once it takes control we offer a Reload toast instead of silently mixing
 * old markup with new cached assets. */
function showUpdateToast() {
  const host = document.getElementById("toasts");
  if (!host || document.getElementById("swUpdateToast")) return;
  const el = document.createElement("div");
  el.id = "swUpdateToast";
  el.className = "toast";
  el.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = "Road Ready was updated — reload for the latest version.";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn ghost";
  btn.textContent = "Reload";
  on(btn, "click", () => location.reload());
  el.append(text, btn);
  host.appendChild(el);
}
/* Connectivity pill. Road Ready is offline-first: losing the network only
 * costs the one-time Great Britain bank download and manual cloud sync, so
 * the badge stays quiet and factual instead of blocking study. */
function initNetPill() {
  const pill = document.getElementById("netPill");
  if (!pill) return;
  const paint = () => {
    let offline;
    try { offline = navigator.onLine === false; } catch { offline = false; }
    pill.hidden = !offline;
    pill.title = offline
      ? "No connection. Practice, exams and cards still work; the Great Britain bank and cloud sync need a connection."
      : "";
  };
  window.addEventListener("online", paint);
  window.addEventListener("offline", paint);
  paint();
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  // file:// has no SW; only register when served over http(s)
  if (!/^https?:$/.test(location.protocol)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let updateAnnounced = false;
  const activateNow = (worker) => { if (worker) worker.postMessage("skip-waiting"); };
  navigator.serviceWorker.register("sw.js").then((reg) => {
    // An update that finished installing while this tab was closed/open.
    if (reg.waiting && navigator.serviceWorker.controller) activateNow(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        // Take over only when a controller already exists: the very first
        // install should activate quietly, without offering a pointless reload.
        if (installing.state === "installed" && navigator.serviceWorker.controller) activateNow(installing);
      });
    });
  }).catch(err => console.warn("[road-ready] SW:", err));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || updateAnnounced) return;
    updateAnnounced = true;
    showUpdateToast();
  });
}

init();
