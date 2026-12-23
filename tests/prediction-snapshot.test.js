/* Prediction snapshot: "questions seen" must count distinct questions from
 * the active bank, not total answers given. The snapshot pairs questionsSeen
 * with coveragePct (distinct seen / bank), so counting repeats made the two
 * fields contradict each other and overstated the frozen prediction and
 * outcome journal ("40 questions" seen at 25% coverage of a 20-question bank).
 * The snapshot also carries the skill→rating map from the practical log;
 * passing only its values lost the skill ids in the frozen prediction. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Core from "../js/core.js";

const SRC = readFileSync(fileURLToPath(new URL("../js/stats-ui.js", import.meta.url)), "utf8");

function makeUI(state, bank) {
  const win = {};
  const ui = new Function("window", "document", `${SRC}; return window.RoadReadyStatsUI;`)(win, {});
  ui.init({
    Core,
    readiness: () => 0.5,
    getBank: () => bank,
    getState: () => state,
    save: () => {},
    toast: () => {},
    renderHome: () => {},
    renderCalibration: () => {},
    appVersion: () => "test",
  });
  return ui;
}

const bank = Array.from({ length: 20 }, (_, i) => ({ id: `q${i}`, cat: "signs" }));

function stateWith(over = {}) {
  const qstats = {};
  for (let i = 0; i < 5; i++) qstats[`q${i}`] = { seen: 8, correct: 6, wrong: 2 };
  return Object.assign({
    answered: 40, correctCount: 30, timeStudied: 600, exams: [],
    qstats, practical: { log: [] }, settings: { statePack: "generic" },
    predictions: [], outcomes: [], study: { participantId: "rr-test" },
  }, over);
}

describe("prediction snapshot questions seen", () => {
  it("counts distinct questions seen, not total answers given", () => {
    const state = stateWith();
    const ui = makeUI(state, bank);
    const snap = ui.predictionSnapshot();
    expect(snap.questionsSeen).toBe(5);
    expect(snap.coveragePct).toBe(25);
  });

  it("ignores qstats from questions outside the active bank and unseen entries", () => {
    const state = stateWith();
    state.qstats["other-pack-q"] = { seen: 3, correct: 2, wrong: 1 };
    state.qstats["q9"] = { seen: 0, correct: 0, wrong: 0 };
    const ui = makeUI(state, bank);
    expect(ui.predictionSnapshot().questionsSeen).toBe(5);
  });

  it("freezes the distinct count on the prediction and the outcome journal", () => {
    const state = stateWith();
    const ui = makeUI(state, bank);
    const frozen = ui.freezeOfficialPrediction();
    expect(frozen.questionsSeen).toBe(5);
    ui.logOutcome("pass");
    expect(state.predictions).toHaveLength(1);
    expect(state.predictions[0].questionsSeen).toBe(5);
    expect(state.predictions[0].outcome.result).toBe("pass");
    expect(state.outcomes).toHaveLength(1);
    expect(state.outcomes[0].questionsSeen).toBe(5);
  });

  it("freezes the skill→rating map, not an array of rating values", () => {
    const state = stateWith();
    state.practical = {
      log: [{ date: 1, minutes: 30, skills: { mirrors: "good", "roundabout-entry-lane": "ok" } }],
    };
    const ui = makeUI(state, bank);
    const snap = ui.predictionSnapshot();
    expect(snap.skillsRated).toEqual({ mirrors: "good", "roundabout-entry-lane": "ok" });
    const frozen = ui.freezeOfficialPrediction();
    expect(frozen.skillsRated).toEqual({ mirrors: "good", "roundabout-entry-lane": "ok" });
  });
});
