/* Mock debrief comparison: "changes since your last mock" must compare only
 * what was actually recorded. The previous exam row used to be passed without
 * its repeated-misconception count or coverage, so any current repeated
 * misconception was called "new", and the coverage line never appeared. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import Core from "../js/core.js";
import Coach from "../js/coach.js";

const SRC = readFileSync(fileURLToPath(new URL("../js/results-ui.js", import.meta.url)), "utf8");

function makeUI() {
  const dom = new JSDOM('<div id="debrief"></div>', { url: "https://example.test/" });
  const load = new Function("window", "document", `${SRC}; return window.RoadReadyResultsUI;`);
  const ui = load(dom.window, dom.window.document);
  return { dom, ui };
}

const q = (id, cat, concept) => ({ id, cat, concept, q: `Question ${id}?`, choices: ["a", "b", "c"], a: 0, why: "because" });

function debrief(over = {}) {
  return {
    correct: 6, total: 10,
    topicBreakdown: [{ id: "signs", name: "Signs", ok: 3, total: 5 }],
    conceptWeaknesses: [{ key: "stop-sign", label: "Stop sign", missed: 2, total: 2, mastery: 0.2, kind: "misconception" }],
    repeatedMisconceptions: [{ key: "stop-sign", label: "Stop sign", stage: 2, errors: 3 }],
    slowAnswers: [], regressions: [], recentlyLearned: [], caseStudy: [],
    coveragePct: 40,
    ...over,
  };
}

function text(ui, dom, d, prev) {
  ui.renderDebrief(d, true, prev);
  return dom.window.document.getElementById("debrief").textContent;
}

describe("mock debrief — changes since the last mock", () => {
  it("reports fewer repeated mistakes and the coverage change when the previous row recorded them", () => {
    const { dom, ui } = makeUI();
    const t = text(ui, dom, debrief(), { correct: 5, total: 10, pct: 0.5, repeatedMisconceptions: 2, coveragePct: 35 });
    expect(t).toContain("1 fewer repeated mistake.");
    expect(t).toContain("Coverage +5%.");
  });

  it("reports new repeated mistakes only against a recorded previous count", () => {
    const { dom, ui } = makeUI();
    const t = text(ui, dom, debrief({ repeatedMisconceptions: [{}, {}] }), { correct: 5, total: 10, pct: 0.5, repeatedMisconceptions: 1, coveragePct: 40 });
    expect(t).toContain("1 new repeated mistake since last time.");
  });

  it("does not call a repeated mistake new when the previous row has no recorded count", () => {
    const { dom, ui } = makeUI();
    const t = text(ui, dom, debrief(), { correct: 5, total: 10, pct: 0.5 });
    expect(t).not.toMatch(/new repeated mistake/i);
    expect(t).not.toMatch(/fewer repeated mistake/i);
  });

  it("still accepts an array of repeated misconceptions from older callers", () => {
    const { dom, ui } = makeUI();
    const t = text(ui, dom, debrief(), { correct: 5, total: 10, pct: 0.5, repeatedMisconceptions: [{}, {}, {}] });
    expect(t).toContain("2 fewer repeated mistakes.");
  });

  it("adds no comparison section at all when there is no previous sitting", () => {
    const { dom, ui } = makeUI();
    const t = text(ui, dom, debrief(), null);
    expect(t).not.toContain("Changes since your last mock");
  });
});

describe("Coach.mockDebrief coverage", () => {
  it("reports the share of the active bank seen so far", () => {
    const bank = [
      q("a1", "signs", "sign-shape"), q("a2", "signs", "sign-shape"),
      q("b1", "row", "junction-priority"), q("b2", "row", "junction-priority"),
    ];
    const d = Coach.mockDebrief({
      bank,
      answers: [{ qid: "a1", right: true }, { qid: "b1", right: false }],
      qstats: { a1: { seen: 1, correct: 1, wrong: 0 }, b1: { seen: 1, correct: 0, wrong: 1 } },
      misconceptions: {},
    });
    expect(d.coveragePct).toBe(50);
  });
});

describe("sanitizeState exam comparison fields", () => {
  it("preserves repeatedMisconceptions and coveragePct on exam rows", () => {
    const s = Core.sanitizeState({
      v: Core.SCHEMA_VERSION,
      exams: [{ date: 1, label: "Quick Check", pct: 0.5, correct: 5, total: 10, pass: false, repeatedMisconceptions: 2, coveragePct: 35 }],
    });
    expect(s.exams[0].repeatedMisconceptions).toBe(2);
    expect(s.exams[0].coveragePct).toBe(35);
  });

  it("leaves legacy rows without a recorded count so the comparison is skipped", () => {
    const s = Core.sanitizeState({
      v: Core.SCHEMA_VERSION,
      exams: [{ date: 1, label: "Quick Check", pct: 0.5, correct: 5, total: 10, pass: false }],
    });
    expect(s.exams[0].repeatedMisconceptions).toBeUndefined();
    expect(s.exams[0].coveragePct).toBeUndefined();
  });

  it("clamps corrupt values instead of trusting them", () => {
    const s = Core.sanitizeState({
      v: Core.SCHEMA_VERSION,
      exams: [{ date: 1, label: "Quick Check", pct: 0.5, correct: 5, total: 10, pass: false, repeatedMisconceptions: -5, coveragePct: 999 }],
    });
    expect(s.exams[0].repeatedMisconceptions).toBe(0);
    expect(s.exams[0].coveragePct).toBe(100);
  });
});
