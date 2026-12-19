import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const SRC = readFileSync(fileURLToPath(new URL("../js/study-ui.js", import.meta.url)), "utf8");

const CATEGORIES = {
  signs: { name: "Signs & Signals" },
  markings: { name: "Markings & Lanes" },
  row: { name: "Right of Way" },
  speed: { name: "Speed & Distance" },
  parking: { name: "Parking & Stopping" },
};
const TOTAL = Object.keys(CATEGORIES).length;

/** Render the study UI against a fake state; confidence is the initial ratings. */
function harness(confidence = [], exams = []) {
  const dom = new JSDOM(`
    <div id="studyIntro" hidden></div>
    <div id="studyBody">
      <span id="studyPid"></span><span id="studyDay"></span>
      <div id="confidenceSurvey" hidden></div>
      <div id="studyMetrics"></div>
      <button id="btnDiagnostic"></button>
      <button id="btnRetentionProbes"></button>
      <p id="retentionHint"></p>
    </div>
  `, { url: "https://example.test/" });
  const doc = dom.window.document;
  const state = {
    study: {
      enrolledAt: Date.now() - 86400000,
      participantId: "P-1",
      confidence: confidence.map((c) => ({ ...c })),
      retentionLog: [],
    },
    exams: [...exams],
    answered: 0,
    timeStudied: 0,
    qstats: {},
  };
  const save = vi.fn();
  const Core = {
    studyMetrics: () => ({
      daysSinceEnroll: 1,
      diagnosticPct: null, latestMockPct: null, improvementPct: null,
      questionsAnswered: 0, studyHours: 0, mockCount: 0,
      retentionAttempts: 0, retentionCorrect: 0,
    }),
    retentionProbePool: () => [],
  };
  // Inject window/document as parameters, like the account-ui harness: the
  // classic-script module closes over them as free globals in the browser.
  const run = new Function("window", "document", `${SRC}; return window.RoadReadyStudyUI;`);
  const ui = run(dom.window, doc);
  ui.init({ Core, CATEGORIES, getState: () => state, save, getBank: () => [], appVersion: () => "test" });
  return { doc, ui, state, save };
}

const survey = (h) => h.doc.getElementById("confidenceSurvey");
const progress = (h) => survey(h).querySelector(".study-survey-progress").textContent;
const unlock = (h) => survey(h).querySelector(".study-survey-unlock").textContent;
const prompt = (h) => survey(h).querySelector("p").textContent;

describe("study-ui confidence survey", () => {
  it("explains why the baseline exam is locked, with real counts (new learner)", () => {
    const h = harness();
    h.ui.render();

    expect(h.doc.getElementById("btnDiagnostic").disabled).toBe(true);
    expect(survey(h).hidden).toBe(false);
    expect(unlock(h)).toBe(`Rate all ${TOTAL} topics to unlock the baseline exam (3 shown now).`);
    // Only the first batch is rendered, but the guidance makes that explicit.
    expect(survey(h).querySelectorAll(".pl-skill-row").length).toBe(3);
  });

  it("shows progress across 3-at-a-time batches for a returning learner", () => {
    const h = harness([
      { catId: "signs", level: 4 },
      { catId: "markings", level: 2 },
    ]);
    h.ui.render();

    expect(progress(h)).toBe(`Survey progress: 2 of ${TOTAL} topics rated`);
    expect(unlock(h)).toContain(`Rate all ${TOTAL} topics`);
    expect(h.doc.getElementById("btnDiagnostic").disabled).toBe(true);
    // Neutral wording — never "Before studying" — even with existing history.
    expect(prompt(h)).toContain("how confident are you per topic");
    expect(prompt(h)).not.toContain("Before studying");
  });

  it("scales the 'shown now' hint down for the final partial batch", () => {
    const h = harness([
      { catId: "signs", level: 5 },
      { catId: "markings", level: 3 },
      { catId: "row", level: 1 },
      { catId: "speed", level: 4 },
    ]);
    h.ui.render();

    expect(progress(h)).toBe(`Survey progress: 4 of ${TOTAL} topics rated`);
    expect(unlock(h)).toBe(`Rate all ${TOTAL} topics to unlock the baseline exam (1 shown now).`);
    expect(survey(h).querySelectorAll(".pl-skill-row").length).toBe(1);
  });

  it("updates progress when a rating is clicked and persists it", () => {
    const h = harness();
    h.ui.render();
    expect(progress(h)).toBe(`Survey progress: 0 of ${TOTAL} topics rated`);

    survey(h).querySelector("button[data-cat]").click();

    expect(h.state.study.confidence).toHaveLength(1);
    expect(h.save).toHaveBeenCalledOnce();
    expect(progress(h)).toBe(`Survey progress: 1 of ${TOTAL} topics rated`);
  });

  it("hides the survey and unlocks the baseline once every topic is rated", () => {
    const h = harness(Object.keys(CATEGORIES).map((catId) => ({ catId, level: 5 })));
    h.ui.render();

    expect(survey(h).hidden).toBe(true);
    expect(survey(h).querySelector(".study-survey-progress")).toBeNull();
    const btn = h.doc.getElementById("btnDiagnostic");
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toBe("Baseline diagnostic exam");
  });
});
