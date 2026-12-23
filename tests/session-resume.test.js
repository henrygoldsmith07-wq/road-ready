import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Core from "../js/core.js";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const snap = (over = {}) => Object.assign({
  mode: "exam", label: "Mock Exam", pack: "generic", backTo: "home",
  qids: ["a", "b", "c"], i: 1,
  answers: [{ qid: "a", picked: 0, right: true }],
  timeLeft: 120, savedAt: Date.now(),
}, over);

describe("resumed exam clock", () => {
  it("charges the time spent away from the tab against the saved remaining time", () => {
    const savedAt = 1_000_000;
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt)).toBe(600);
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt + 300_000)).toBe(300);
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt + 900_000)).toBe(0);
    // A clock that moved backwards cannot grant extra time.
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt - 60_000)).toBe(600);
  });

  it("keeps the stored seconds for snapshots with no savedAt", () => {
    expect(Core.resumeTimeLeftSecs(600, undefined, Date.now())).toBe(600);
    expect(Core.resumeTimeLeftSecs(null, 0, Date.now())).toBe(0);
  });

  it("returns whole seconds so a resumed timer never renders a fractional second", () => {
    const savedAt = 1_000_000;
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt + 400)).toBe(600);
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt + 1_400)).toBe(599);
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt + 599_600)).toBe(1);
    expect(Core.resumeTimeLeftSecs(600, savedAt, savedAt + 600_000)).toBe(0);
    expect(Number.isInteger(Core.resumeTimeLeftSecs(3420, savedAt, savedAt + 630))).toBe(true);
  });
});

describe("resume snapshots", () => {
  it("roundtrips a valid snapshot", () => {
    const built = Core.buildResumeSnapshot(snap());
    expect(built).toBeTruthy();
    const r = Core.parseResumeSnapshot(JSON.stringify(built), {
      pack: "generic", nowMs: Date.now(), resolve: () => true,
    });
    expect(r.ok).toBe(true);
    expect(r.snapshot.qids).toEqual(["a", "b", "c"]);
  });

  it("rejects corrupt, stale, pack-mismatch and missing questions", () => {
    expect(Core.parseResumeSnapshot("not-json", {}).ok).toBe(false);
    expect(Core.parseResumeSnapshot({ v: 2 }, {}).ok).toBe(false);
    const old = Core.buildResumeSnapshot(snap({ savedAt: Date.now() - 8 * 86400000 }));
    expect(Core.parseResumeSnapshot(old, { nowMs: Date.now() }).error).toBe("stale");
    const good = Core.buildResumeSnapshot(snap());
    expect(Core.parseResumeSnapshot(good, { pack: "CA", nowMs: Date.now() }).error).toBe("pack-mismatch");
    expect(Core.parseResumeSnapshot(good, { pack: "generic", nowMs: Date.now(), resolve: (id) => id !== "b" }).ok).toBe(false);
  });

  it("keeps the promised set size across a reload, but does not invent one", () => {
    // A practice set grows as repair questions are appended; the snapshot has
    // to remember where the promised set ended or the summary miscounts.
    const grown = Core.buildResumeSnapshot(snap({
      mode: "practice", qids: ["a", "b", "c", "d", "e"], i: 2, baseCount: 3,
    }));
    expect(grown.baseCount).toBe(3);
    const r = Core.parseResumeSnapshot(grown, { pack: "generic", nowMs: Date.now(), resolve: () => true });
    expect(r.ok).toBe(true);
    expect(r.snapshot.baseCount).toBe(3);
    // An un-grown queue omits the field, keeping the old snapshot shape.
    expect(Core.buildResumeSnapshot(snap())).not.toHaveProperty("baseCount");
    // Never larger than the queue it describes.
    expect(Core.buildResumeSnapshot(snap({ baseCount: 99 }))).not.toHaveProperty("baseCount");
  });

  it("rejects out-of-range progress and oversized banks", () => {
    expect(Core.buildResumeSnapshot(snap({ i: 5 }))).toBeNull();
    expect(Core.buildResumeSnapshot(snap({ mode: "sim" }))).toBeNull();
    expect(Core.buildResumeSnapshot(snap({ qids: [] }))).toBeNull();
  });
});

/* Full-shell boot harness (same shape as boot-smoke.test.js) with a small
 * injected hook so the app's module-scoped state/session are reachable. This
 * lets the resume regressions exercise the REAL snapshotSession /
 * resumeSnapshot / recordAnswer code paths rather than restating their logic
 * against Core. The hook is appended to app.js in memory only — app.js on disk
 * is unchanged, and `init()` still runs exactly as it does at boot. */
const HTML = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const SCRIPTS = [...HTML.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
const HOOK = `
window.__rrTest = {
  get session(){ return session; }, set session(v){ session = v; },
  get state(){ return state; },
  get pendingResume(){ return pendingResume; }, set pendingResume(v){ pendingResume = v; },
  get byId(){ return byId; },
  get RESUME_KEY(){ return RESUME_KEY; },
  loadPendingResume, snapshotSession, persistSession, resumeSnapshot,
  resumeIndexAfterAnswers, recordAnswer, applyTheme, beginQuiz,
};
`;
function bootApp() {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => {
    if (e && e.message && /scrollTo|scrollIntoView/.test(e.message)) return;
    throw e;
  });
  const dom = new JSDOM(HTML, {
    url: "http://localhost/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    virtualConsole,
  });
  if (!dom.window.matchMedia) {
    dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  }
  if (!dom.window.requestIdleCallback) {
    dom.window.requestIdleCallback = (cb) => dom.window.setTimeout(() => cb({ timeRemaining: () => 50 }), 0);
  }
  const bundle = SCRIPTS.map((src) => {
    const raw = readFileSync(fileURLToPath(new URL(`../${src}`, import.meta.url)), "utf8");
    const code = src === "js/app.js" ? raw.replace(/init\(\);\s*$/, `${HOOK}\ninit();\n`) : raw;
    return `\n;/* ---- ${src} ---- */\n${code}`;
  }).join("\n");
  dom.window.eval(bundle);
  return dom;
}

describe("live resume (app.js integration)", () => {
  let dom, t, realIds;
  beforeAll(() => {
    dom = bootApp();
    t = dom.window.__rrTest;
    realIds = Object.keys(t.byId).slice();
  });
  afterAll(() => { if (dom) dom.window.close(); });

  it("derives exam timeLeft from the wall clock, not the stale tick value", () => {
    const q = { id: "clock-q", q: "Q", choices: ["a", "b", "c", "d"], a: 0, why: "w", cat: "rules" };
    t.byId[q.id] = q;
    t.state.settings.statePack = "generic";
    t.session = {
      mode: "exam", label: "Mock", questions: [q], i: 0, correct: 0, answers: [],
      timeLeft: 999, // deliberately stale: a throttled background tab never ticked
      endTs: Date.now() + 120 * 1000, timerId: null,
      marathon: false, requeued: {}, skipped: 0, baseCount: 1,
    };
    const built = t.snapshotSession();
    expect(built).toBeTruthy();
    // Write-time derivation caps timeLeft at the real remaining time and
    // ignores the stale 999s sitting on the session object.
    expect(built.timeLeft).toBeLessThanOrEqual(120);
    expect(built.timeLeft).toBeGreaterThanOrEqual(119);
    const r = Core.parseResumeSnapshot(JSON.stringify(built), {
      pack: "generic", nowMs: Date.now(), resolve: () => true,
    });
    expect(r.ok).toBe(true);
    expect(r.snapshot.timeLeft).toBe(built.timeLeft);
  });

  it("falls back to the stored timeLeft before a live clock exists", () => {
    const q = { id: "clock-q2", q: "Q", choices: ["a", "b", "c", "d"], a: 0, why: "w", cat: "rules" };
    t.byId[q.id] = q;
    t.state.settings.statePack = "generic";
    t.session = {
      mode: "exam", label: "Mock", questions: [q], i: 0, correct: 0, answers: [],
      timeLeft: 120, endTs: 0, timerId: null, // beginQuiz persists before endTs
      marathon: false, requeued: {}, skipped: 0, baseCount: 1,
    };
    expect(t.snapshotSession().timeLeft).toBe(120);
  });

  it("advances past a question already answered when the snapshot was written", () => {
    const ids = realIds.slice(0, 3);
    expect(ids.length).toBe(3);
    t.state.settings.statePack = "generic";
    // i points at ids[1] (just answered) while answers already contains it —
    // exactly the state persistSession leaves during the auto-advance gap.
    const built = Core.buildResumeSnapshot({
      mode: "practice", label: "Set", backTo: "home", pack: "generic",
      qids: ids, i: 1,
      answers: [
        { qid: ids[0], picked: 0, right: true },
        { qid: ids[1], picked: 1, right: false },
      ],
      timeLeft: null, savedAt: Date.now(),
    });
    const r = Core.parseResumeSnapshot(JSON.stringify(built), {
      pack: "generic", nowMs: Date.now(), resolve: () => true,
    });
    expect(r.ok).toBe(true);
    t.pendingResume = r.snapshot;
    t.resumeSnapshot();
    // Resume lands on the next UNANSWERED question, not the one just answered.
    expect(t.session.i).toBe(2);
    expect(t.session.questions[t.session.i].id).toBe(ids[2]);
    expect(t.session.answers.length).toBe(2); // no phantom answer added
  });

  it("renders a whole-second timer immediately after resuming an exam", () => {
    const ids = realIds.slice(0, 3);
    t.state.settings.statePack = "generic";
    const built = Core.buildResumeSnapshot({
      mode: "exam", label: "Mock Exam", backTo: "home", pack: "generic",
      qids: ids, i: 0, answers: [], timeLeft: 600, savedAt: Date.now() - 400,
    });
    const r = Core.parseResumeSnapshot(JSON.stringify(built), {
      pack: "generic", nowMs: Date.now(), resolve: () => true,
    });
    expect(r.ok).toBe(true);
    t.pendingResume = r.snapshot;
    t.resumeSnapshot();
    const timer = dom.window.document.getElementById("qTimer").textContent.trim();
    expect(timer).toMatch(/^\d+:\d{2}$/);
    if (t.session && t.session.timerId) dom.window.clearInterval(t.session.timerId);
  });

  it("skips duplicates correctly for requeued questions", () => {
    // "x" was answered once and requeued at the tail. One answer consumes
    // only the first "x", so the requeued copy is still shown.
    expect(t.resumeIndexAfterAnswers(["x", "y", "x"], [{ qid: "x" }], 0)).toBe(1);
    expect(t.resumeIndexAfterAnswers(["x", "y", "x"], [{ qid: "x" }, { qid: "y" }], 1)).toBe(2);
    // A just-answered question at the current index is skipped.
    expect(t.resumeIndexAfterAnswers(["a", "b", "c"], [{ qid: "a" }, { qid: "b" }], 1)).toBe(2);
  });

  it("never records the same question twice at the current index", () => {
    const q = t.byId[realIds[0]];
    t.state.qstats = {};
    t.state.answered = 0;
    t.session = {
      mode: "practice", label: "Set", questions: [q], i: 0, correct: 0,
      answers: [{ qid: q.id, picked: 0, right: true }],
      finished: false, shownAt: 0, requeued: {}, marathon: false,
      skipped: 0, baseCount: 1, endTs: 0, timerId: null,
    };
    t.recordAnswer(q, true);
    t.recordAnswer(q, true); // duplicate event for the same index/qid
    expect(t.state.qstats[q.id].seen).toBe(1);
    expect(t.state.answered).toBe(1);
  });

  it("names the theme button for the mode it switches to", () => {
    const btn = dom.window.document.getElementById("btnTheme");
    t.state.settings.theme = "light";
    t.applyTheme();
    expect(btn.getAttribute("aria-label")).toBe("Switch to dark mode");
    expect(btn.title).toBe("Switch to dark mode");
    t.state.settings.theme = "dark";
    t.applyTheme();
    expect(btn.getAttribute("aria-label")).toBe("Switch to light mode");
    expect(btn.title).toBe("Switch to light mode");
  });

  it("surfaces the resume banner after backing out of a live exam", () => {
    t.state.settings.statePack = "generic";
    t.session = {
      mode: "exam", label: "Mock", questions: [t.byId[realIds[0]], t.byId[realIds[1]]],
      i: 0, correct: 0, answers: [], timeLeft: 120,
      endTs: Date.now() + 120 * 1000, timerId: null,
      finished: false, marathon: false, requeued: {}, skipped: 0, baseCount: 2,
    };
    const origConfirm = dom.window.confirm;
    dom.window.confirm = () => true;
    try {
      dom.window.document.getElementById("btnBack")
        .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
    } finally { dom.window.confirm = origConfirm; }
    expect(t.session).toBeNull();
    expect(t.pendingResume).toBeTruthy();
    expect(dom.window.document.getElementById("resumeBanner").hidden).toBe(false);
  });

  it("leaves Enter on the feedback source link to the link itself", () => {
    const doc = dom.window.document;
    // Put the quiz view in front (the document handler keys off the active view).
    doc.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-quiz"));
    t.session = {
      mode: "practice", label: "Set", questions: [t.byId[realIds[0]], t.byId[realIds[1]]],
      i: 0, correct: 0, answers: [], finished: false, answeredCurrent: true,
      shownAt: 0, requeued: {}, marathon: false, skipped: 0,
      baseCount: 2, endTs: 0, timerId: null,
    };
    doc.getElementById("btnNext").disabled = false;
    doc.getElementById("fbSource")
      .dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(t.session.i).toBe(0); // link owns Enter — nextQuestion was not called
    // Control: Enter elsewhere in the quiz still advances.
    doc.body.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(t.session.i).toBe(1);
  });

  it("leaves quiz letter shortcuts on a focused control to that control", () => {
    const doc = dom.window.document;
    doc.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-quiz"));
    t.session = {
      mode: "practice", label: "Set", questions: [t.byId[realIds[0]], t.byId[realIds[1]]],
      i: 0, correct: 0, answers: [], finished: false, answeredCurrent: true,
      shownAt: 0, requeued: {}, marathon: false, skipped: 0,
      baseCount: 2, endTs: 0, timerId: null,
    };
    const QuizUI = dom.window.RoadReadyQuizUI;
    let flags = 0, reports = 0;
    const realFlag = QuizUI.toggleFlag, realReport = QuizUI.openReport;
    QuizUI.toggleFlag = () => { flags += 1; };
    QuizUI.openReport = () => { reports += 1; };
    try {
      // Report/Save/Cancel are real buttons in the quiz view. A focused button
      // owns these letters: hijacking them blocked normal keyboard operation.
      for (const key of ["f", "r", "s"]) {
        const btn = doc.getElementById("btnReport");
        btn.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true }));
      }
      expect(flags).toBe(0);
      expect(reports).toBe(0);

      // The same keys on the card still drive the shortcuts.
      doc.body.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "f", bubbles: true }));
      doc.body.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "r", bubbles: true }));
      expect(flags).toBe(1);
      expect(reports).toBe(1);
    } finally {
      QuizUI.toggleFlag = realFlag;
      QuizUI.openReport = realReport;
    }
  });

  it("leaves Space on a focused Commute button to the button, not playback", () => {
    const doc = dom.window.document;
    doc.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-commute"));
    const CommuteUI = dom.window.RoadReadyCommuteUI;
    const realToggle = CommuteUI.toggle;
    let toggles = 0;
    CommuteUI.toggle = () => { toggles += 1; };
    try {
      // A focused control owns Space: Back/Next etc. must still work by keyboard.
      const onButton = new dom.window.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
      doc.getElementById("btnBack").dispatchEvent(onButton);
      expect(toggles).toBe(0);
      expect(onButton.defaultPrevented).toBe(false);

      // Space on the card itself still drives hands-free playback.
      const onCard = new dom.window.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
      doc.body.dispatchEvent(onCard);
      expect(toggles).toBe(1);
      expect(onCard.defaultPrevented).toBe(true);
    } finally {
      CommuteUI.toggle = realToggle;
    }
  });

  it("announces and holds controls while the GB pack downloads", async () => {
    const Packs = dom.window.RoadReadyPacks;
    const origEnsure = Packs.ensureUkPack;
    const origLoaded = Packs.ukLoaded;
    let resolveLoad;
    Packs.ukLoaded = () => false;
    Packs.ensureUkPack = () => new Promise((r) => { resolveLoad = r; });
    const sel = dom.window.document.getElementById("selStatePack");
    const note = dom.window.document.getElementById("statePackNote");
    const done = dom.window.document.getElementById("btnSettingsDone");
    const origText = note.textContent;
    const origPack = t.state.settings.statePack;
    try {
      sel.value = "UK";
      sel.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      // The status is set synchronously before switchPack's first await.
      expect(note.textContent).toBe("Downloading Great Britain questions…");
      expect(note.getAttribute("role")).toBe("status");
      expect(sel.disabled).toBe(true);
      expect(done.disabled).toBe(true);
      resolveLoad();
      // Let the awaited switchPack + handler continuation settle.
      await new Promise((r) => setTimeout(r, 0));
      expect(sel.disabled).toBe(false);
      expect(done.disabled).toBe(false);
      expect(note.textContent).toBe(origText);
      expect(t.state.settings.statePack).toBe("UK");
    } finally {
      Packs.ensureUkPack = origEnsure;
      Packs.ukLoaded = origLoaded;
      t.state.settings.statePack = origPack;
    }
  });
});
