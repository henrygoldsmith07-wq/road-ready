/* Progress summary: the "last N mocks averaged …" line must measure
 * comparable sittings honestly. Mocks come in different lengths (Quick Check
 * 10, Weak Topics 20, Official Simulation 50), so averaging raw correct
 * counts and dividing by the oldest exam's total could print an impossible
 * "21/10". The count form stays only when every recent sitting had the same
 * length; mixed lengths report the mean percentage across the sittings. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import Core from "../js/core.js";
import Coach from "../js/coach.js";

const SRC = readFileSync(fileURLToPath(new URL("../js/stats-ui.js", import.meta.url)), "utf8");

function summaryFor(exams) {
  const dom = new JSDOM('<div id="progressSummary" hidden></div>', { url: "https://example.test/" });
  const doc = dom.window.document;
  const run = new Function("window", "document", `${SRC}; return window.RoadReadyStatsUI;`);
  const ui = run(dom.window, doc);
  const state = { qstats: {}, misconceptions: {}, exams, hazardLog: [] };
  ui.init({
    Core, Coach, Mastery: null,
    getState: () => state,
    getBank: () => [],
    hazardCategories: () => null,
  });
  ui.renderProgressSummary();
  return doc.getElementById("progressSummary").textContent;
}

const exam = (total, correct, extra = {}) => Object.assign({
  date: 1000 + total, label: "Mock", correct, total, pct: correct / total,
  pass: correct / total >= 0.8,
}, extra);

describe("progress summary mock average", () => {
  it("reports a mean percentage, not an impossible fraction, for mixed-length sittings", () => {
    const text = summaryFor([
      exam(10, 8, { label: "Quick Check" }),
      exam(10, 9, { label: "Quick Check" }),
      exam(50, 45, { label: "Official Simulation" }),
    ]);
    expect(text).not.toContain("21/10");
    expect(text).toContain("Your last 3 mocks averaged 87%.");
  });

  it("uses a percentage when the longer sitting comes first", () => {
    const text = summaryFor([exam(50, 40), exam(10, 8), exam(10, 9)]);
    expect(text).not.toContain("/50");
    expect(text).toContain("Your last 3 mocks averaged 83%.");
  });

  it("keeps the count form when every recent sitting had the same length", () => {
    const text = summaryFor([exam(50, 40), exam(50, 42), exam(50, 44)]);
    expect(text).toContain("Your last 3 mocks averaged 42/50.");
  });

  it("keeps the count form for a single sitting", () => {
    const text = summaryFor([exam(50, 40)]);
    expect(text).toContain("Your last 1 mock averaged 40/50.");
  });
});
