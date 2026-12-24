/* Reported-issue dates: the Review screen shows the day a report was filed
 * next to the question, and the "Copy summary for the maintainer" export
 * carries the same date. Both used the UTC day (toISOString().slice(0, 10)),
 * while the rest of the app — streaks, daily goals, study activity, retention
 * days — works on the learner's local calendar day (Core.localDay). A report
 * filed at 19:30 in Los Angeles (03:30 UTC the next day) showed tomorrow's
 * date; a report filed at 00:30 BST in London showed yesterday's. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import Core from "../js/core.js";
import Coach from "../js/coach.js";

const SRC = readFileSync(fileURLToPath(new URL("../js/review-ui.js", import.meta.url)), "utf8");

function withTz(tz, fn) {
  const original = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
}

function renderReports(reports) {
  const dom = new JSDOM(
    '<div id="reviewSub"></div><div id="reviewSummary"></div><div id="reviewGroups"></div><div id="reviewList"></div><button id="btnDrillMissed"></button>',
    { url: "https://example.test/" }
  );
  const doc = dom.window.document;
  let copied = null;
  Object.defineProperty(dom.window.navigator, "clipboard", {
    configurable: true,
    value: { writeText: (text) => { copied = text; return Promise.resolve(); } },
  });
  const run = new Function("window", "document", "navigator", `${SRC}; return window.RoadReadyReviewUI;`);
  const ui = run(dom.window, doc, dom.window.navigator);
  const bank = [{ id: "q1", q: "Question one?", choices: ["a", "b"], a: 0, why: "because" }];
  const state = { qstats: {}, misconceptions: {}, reviewSnoozed: {}, issueReports: reports };
  ui.init({
    Core, Coach,
    getState: () => state,
    getBank: () => bank,
    getQuestion: (id) => bank.find((q) => q.id === id) || null,
    icon: () => "",
    escapeHTML: (s) => String(s),
    sourceCitationHTML: () => "",
    signArt: () => "",
    startPractice: () => {},
    shuffle: (a) => a,
    alert: () => {},
  });
  ui.render();
  const card = doc.getElementById("reportedIssues");
  const copyBtn = Array.from(card.querySelectorAll("button")).find((b) => b.textContent.includes("Copy summary"));
  return { card, copySummary: () => { copyBtn.click(); return copied; } };
}

describe("reported issue dates", () => {
  it("shows the local day a report was filed, not the UTC day", () => {
    withTz("America/Los_Angeles", () => {
      // 2026-01-02T03:30Z is 2026-01-01 19:30 in Los Angeles.
      const { card } = renderReports({ q1: { kind: "typo", note: "late evening report", at: Date.UTC(2026, 0, 2, 3, 30) } });
      expect(card.textContent).toContain("(2026-01-01)");
      expect(card.textContent).not.toContain("(2026-01-02)");
    });
  });

  it("shows the local day when the learner is ahead of UTC", () => {
    withTz("Europe/London", () => {
      // 2026-07-01T23:30Z is 2026-07-02 00:30 BST in London.
      const { card } = renderReports({ q1: { kind: "typo", note: "after midnight", at: Date.UTC(2026, 6, 1, 23, 30) } });
      expect(card.textContent).toContain("(2026-07-02)");
      expect(card.textContent).not.toContain("(2026-07-01)");
    });
  });

  it("copies the local day in the maintainer summary", () => {
    withTz("America/Los_Angeles", () => {
      const { copySummary } = renderReports({ q1: { kind: "typo", note: "late evening report", at: Date.UTC(2026, 0, 2, 3, 30) } });
      const summary = JSON.parse(copySummary());
      expect(summary).toHaveLength(1);
      expect(summary[0].reported).toBe("2026-01-01");
    });
  });
});
