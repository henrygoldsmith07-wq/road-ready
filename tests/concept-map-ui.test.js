/* Concept map disclosures: each "Details" summary needs its own accessible
 * name so screen-reader users can tell the concepts apart. */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const UI_SRC = readFileSync(fileURLToPath(new URL("../js/concept-map-ui.js", import.meta.url)), "utf8");

function harness() {
  const dom = new JSDOM(`
    <h1 id="cmTitle"></h1>
    <p id="cmSub"></p>
    <div id="cmStatements"></div>
    <div id="cmList"></div>
    <button id="btnCmDrill"></button>
    <button id="btnCmBack"></button>
  `, { url: "https://example.test/" });

  // Two distinct concepts with distinct display labels. Mastery is stubbed so
  // the test drives the exact labels the UI receives in each row.
  const rows = [
    { key: "stopping-distance", label: "Stopping distance", state: "unseen",
      questionCount: 1, evidence: { attempts: 0 }, misconception: null,
      transfer: { canShowTransfer: false }, nextAction: { label: "Introduce this concept" } },
    { key: "speed-limits", label: "Speed limits", state: "unseen",
      questionCount: 1, evidence: { attempts: 0 }, misconception: null,
      transfer: { canShowTransfer: false }, nextAction: { label: "Introduce this concept" } },
  ];
  const Mastery = {
    MASTERY_DISPLAY: { unseen: "Unseen" },
    MASTERY_PLAIN: { unseen: "You have not met this one yet." },
    conceptMap: vi.fn(() => rows),
    masterySummary: vi.fn(() => ({ statements: ["2 concepts here are still untested."] })),
  };
  const Core = { conceptKeyOf: (q) => q.concept, groupByConcept: () => new Map() };

  // Classic-script module: inject window/document as the bare globals the
  // browser would provide, the same way account-ui/study-ui tests do.
  const run = new Function("window", "document", `${UI_SRC}; return window.RoadReadyConceptMapUI;`);
  const ui = run(dom.window, dom.window.document);
  ui.init({
    Core,
    Mastery,
    CATEGORIES: { signs: { name: "Signs & Signals" } },
    getState: () => ({ qstats: {}, misconceptions: {} }),
    getBank: () => [],
    icon: () => "<svg></svg>",
    startPractice: vi.fn(),
    shuffle: (a) => a,
    showView: vi.fn(),
  });
  return { dom, ui, rows };
}

describe("concept-map-ui disclosure summaries", () => {
  it("names each Details summary with its concept label while keeping visible text short", () => {
    const { dom, ui, rows } = harness();
    ui.render("signs");
    const doc = dom.window.document;

    const cardLabels = [...doc.querySelectorAll("#cmList .cm-card .cm-label")].map((el) => el.textContent);
    expect(cardLabels).toEqual([rows[0].label, rows[1].label]);

    const summaries = [...doc.querySelectorAll("#cmList .cm-card summary")];
    expect(summaries).toHaveLength(2);
    const names = summaries.map((s) => s.getAttribute("aria-label"));
    // Each disclosure is distinguishable and contains the real display label.
    expect(names[0]).toContain(rows[0].label);
    expect(names[1]).toContain(rows[1].label);
    expect(new Set(names).size).toBe(2);
    // The a11y name is additive: visible copy is still just "Details".
    for (const s of summaries) expect(s.textContent).toBe("Details");
  });
});
