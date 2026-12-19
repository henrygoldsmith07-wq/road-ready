/* Mock score trend: only comparable official simulations are plotted, with
 * exact values and an honest empty state. Core logic + Progress rendering. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import Core from "../js/core.js";

const SRC = readFileSync(fileURLToPath(new URL("../js/stats-ui.js", import.meta.url)), "utf8");

const exam = (date, pct, correct, total, pass, extra = {}) =>
  Object.assign({ date, label: "CA Simulation", pct, correct, total, pass, official: true }, extra);

function harness(exams) {
  const dom = new JSDOM(`
    <p id="mockTrendSummary"></p>
    <div id="mockTrendChart" role="img"></div>
    <div><span id="mockTrendStart"></span><span id="mockTrendEnd"></span></div>
    <p id="mockTrendEmpty" hidden>No official simulations yet.</p>
    <table id="mockTrendTable"><caption>Scores</caption>
      <thead><tr><th>Date</th><th>Simulation</th><th>Score</th><th>Result</th></tr></thead>
      <tbody></tbody></table>
  `, { url: "https://example.test/" });
  const doc = dom.window.document;
  const run = new Function("window", "document", `${SRC}; return window.RoadReadyStatsUI;`);
  const ui = run(dom.window, doc);
  ui.init({ Core, getState: () => ({ exams }) });
  return { doc, ui };
}

describe("Core.mockTrend", () => {
  it("returns an honest empty result with no exams", () => {
    const t = Core.mockTrend([]);
    expect(t.points).toEqual([]);
    expect(t.count).toBe(0);
    expect(t.shown).toBe(0);
    expect(t.excluded).toBe(0);
    expect(t.latest).toBeNull();
    expect(t.best).toBeNull();
    expect(t.passes).toBe(0);
    expect(t.deltaPct).toBeNull();
  });

  it("plots only comparable official simulations, in chronological order", () => {
    const exams = [
      exam(4000, 0.88, 44, 50, true, { label: "Latest CA Simulation" }),
      exam(1000, 0.72, 36, 50, false),
      exam(3000, 0.84, 42, 50, true),
      exam(2000, 0.78, 39, 50, false),
      exam(5000, 0.88, 44, 50, true, { tag: "test-day" }),
      exam(6000, 0.6, 6, 10, false, { official: false }),
      exam(7000, 0.55, 11, 20, false, { official: false, tag: "diagnostic" }),
      exam(8000, 0.9, 45, 50, true, { total: 0 }),
    ];
    const t = Core.mockTrend(exams);
    expect(t.count).toBe(4);
    expect(t.excluded).toBe(4);
    expect(t.points.map((p) => p.pct)).toEqual([72, 78, 84, 88]);
    expect(t.points[3].label).toBe("Latest CA Simulation");
    expect(t.latest.pct).toBe(88);
    expect(t.best.pct).toBe(88);
    expect(t.passes).toBe(2);
    expect(t.deltaPct).toBe(16);
    expect(exams[0].pct).toBe(0.88); // input is not mutated
  });

  it("clamps malformed values instead of charting NaN or impossible scores", () => {
    const t = Core.mockTrend([
      exam("2000", "0.92", "46", "50", true),
      exam(1000, "oops", NaN, 50, false),
      exam(3000, -1, 0, 50, false),
    ]);
    expect(t.points.map((p) => p.pct)).toEqual([0, 92, 0]);
    expect(t.points.every((p) => Number.isFinite(p.pct) && Number.isFinite(p.correct) && p.total > 0)).toBe(true);
    expect(t.points[1].correct).toBe(46);
  });

  it("caps the number of plotted points without losing the measured summary", () => {
    const exams = [0.6, 0.7, 0.8, 0.9].map((pct, i) => exam((i + 1) * 1000, pct, 30 + i * 5, 50, pct >= 0.8));
    const t = Core.mockTrend(exams, { limit: 2 });
    expect(t.points.map((p) => p.pct)).toEqual([80, 90]);
    expect(t.count).toBe(4);
    expect(t.best.pct).toBe(90);
    expect(t.passes).toBe(2);
    expect(t.deltaPct).toBe(10);
  });
});

describe("Progress mock trend rendering", () => {
  it("renders one exact, labelled point per official simulation with a scoped summary", () => {
    const exams = [
      exam(1000, 0.72, 36, 50, false),
      exam(2000, 0.84, 42, 50, true),
      exam(3000, 0.92, 46, 50, true),
      exam(4000, 0.6, 6, 10, false, { official: false }),
    ];
    const { doc, ui } = harness(exams);
    ui.renderMockTrend();
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("3 official simulations");
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("latest 92% (46/50)");
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("best 92%");
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("2 cleared their own pass bar");
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("Up 20 points");
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("1 other exam");
    expect(doc.getElementById("mockTrendChart").querySelectorAll(".mock-point")).toHaveLength(3);
    expect(doc.getElementById("mockTrendChart").querySelectorAll(".mock-point.pass")).toHaveLength(2);
    expect(doc.getElementById("mockTrendChart").querySelector(".is-latest").title).toContain("46/50");
    expect(doc.getElementById("mockTrendEmpty").hidden).toBe(true);
    const rows = doc.querySelectorAll("#mockTrendTable tbody tr");
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector("td").textContent).toBe("CA Simulation");
    expect(rows[2].querySelectorAll("td")[1].textContent).toBe("92% (46/50)");
    expect(doc.getElementById("mockTrendChart").getAttribute("aria-label")).toContain("best 92%");
  });

  it("shows an honest empty state instead of a chart when no official mock exists", () => {
    const { doc, ui } = harness([
      exam(1000, 0.6, 6, 10, false, { official: false }),
      exam(2000, 0.88, 44, 50, true, { tag: "test-day" }),
    ]);
    ui.renderMockTrend();
    expect(doc.getElementById("mockTrendSummary").textContent).toContain("No official simulations yet");
    expect(doc.getElementById("mockTrendEmpty").hidden).toBe(false);
    expect(doc.getElementById("mockTrendChart").querySelectorAll(".mock-point")).toHaveLength(0);
    expect(doc.querySelectorAll("#mockTrendTable tbody tr")).toHaveLength(0);
    expect(doc.getElementById("mockTrendChart").getAttribute("aria-label")).toContain("no official simulations");
  });
});
