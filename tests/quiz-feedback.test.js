/* Quiz feedback accessibility: correctness on a marked choice used to be
 * carried only by colour/strikethrough and aria-hidden icons, and the Flag
 * button's aria-pressed never moved off "false". Both states must survive a
 * screen reader: the flag announced as pressed/unpressed, and each marked
 * choice announced as correct or as the learner's incorrect pick. */
import { describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = readFileSync(fileURLToPath(new URL("../js/quiz-ui.js", import.meta.url)), "utf8");

function icon(name, size) {
  return `<svg class="ic" aria-hidden="true" data-icon="${name}" width="${size}" height="${size}"></svg>`;
}

function harness(session, state) {
  const dom = new JSDOM('<!doctype html><html><body><button id="btnFlag" aria-pressed="false">Flag</button><div id="choices"></div></body></html>', { url: "https://example.test/" });
  new Function("window", "document", SRC)(dom.window, dom.window.document);
  const ui = dom.window.RoadReadyQuizUI;
  ui.init({ icon, getState: () => state, getSession: () => session, save: vi.fn() });
  return { ui, doc: dom.window.document };
}

function addChoices(doc, count = 4) {
  const box = doc.getElementById("choices");
  box.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const b = doc.createElement("button");
    b.className = "choice";
    b.innerHTML = `<span class="choice-key">${i + 1}</span><span class="choice-text">Choice ${i}</span><span class="choice-mark"></span>`;
    box.appendChild(b);
  }
  return [...box.querySelectorAll(".choice")];
}

/* renderQuiz touches most of the quiz view, so it needs a fuller DOM than the
 * flag/mark tests above. Same harness pattern (JSDOM + new Function + init),
 * with a deterministic shuffle and a speak spy injected as dependencies. */
function renderHarness(session, state, deps = {}) {
  const dom = new JSDOM('<!doctype html><html><body>'
    + '<div id="qprogBar"></div><div id="qCounter"></div><div id="qCategory"></div>'
    + '<div id="signFrame"></div><div id="qScene"></div><div id="qCase"></div>'
    + '<div id="qText"></div><div id="choices"></div><div id="feedback"></div>'
    + '<div id="fbRepair"></div><a id="fbSource"></a>'
    + '<button id="btnNext"></button><button id="btnSkip"></button>'
    + '<button id="btnFlag" aria-pressed="false">Flag</button>'
    + '<button id="btnReport"></button><div id="reportPane"></div>'
    + '</body></html>', { url: "https://example.test/" });
  new Function("window", "document", SRC)(dom.window, dom.window.document);
  const ui = dom.window.RoadReadyQuizUI;
  const speak = vi.fn();
  ui.init({
    CATEGORIES: {},
    icon,
    escapeHTML: (s) => String(s),
    signArt: () => "",
    shuffle: (a) => [...a].reverse(), // deterministic: [3,2,1,0]
    speak,
    getState: () => state,
    getSession: () => session,
    save: vi.fn(),
    ...deps,
  });
  return { ui, doc: dom.window.document, speak };
}

describe("quiz feedback accessibility", () => {
  describe("flag button aria-pressed", () => {
    it("keeps aria-pressed in sync with the flag state on every toggle", () => {
      const session = { questions: [{ id: "q1" }], i: 0 };
      const state = { flagged: {} };
      const { ui, doc } = harness(session, state);
      const btn = doc.getElementById("btnFlag");

      ui.updateFlagBtn();
      expect(btn.getAttribute("aria-pressed")).toBe("false");
      expect(btn.classList.contains("flagged")).toBe(false);

      ui.toggleFlag();
      expect(state.flagged.q1).toBe(true);
      expect(btn.getAttribute("aria-pressed")).toBe("true");
      expect(btn.textContent).toContain("Flagged");
      expect(btn.classList.contains("flagged")).toBe(true);

      ui.toggleFlag();
      expect(state.flagged.q1).toBeUndefined();
      expect(btn.getAttribute("aria-pressed")).toBe("false");
      expect(btn.textContent).toContain("Flag");
      expect(btn.classList.contains("flagged")).toBe(false);
    });

    it("renders aria-pressed=true for a question already flagged", () => {
      const state = { flagged: { q1: true } };
      const { ui, doc } = harness({ questions: [{ id: "q1" }], i: 0 }, state);
      ui.updateFlagBtn();
      expect(doc.getElementById("btnFlag").getAttribute("aria-pressed")).toBe("true");
    });
  });

  describe("marked choice feedback", () => {
    it("exposes hidden correct/incorrect text while keeping the aria-hidden icons", () => {
      const session = { questions: [{ id: "q1", a: 0 }], i: 0, order: [0, 1, 2, 3] };
      const { ui, doc } = harness(session, { flagged: {} });
      const btns = addChoices(doc);
      ui.markChoiceButtons({ id: "q1", a: 0 }, btns[1]);

      const correctMark = btns[0].querySelector(".choice-mark");
      const correctLabel = correctMark.querySelector(".sr-only");
      expect(btns[0].classList.contains("correct")).toBe(true);
      expect(correctLabel).not.toBeNull();
      expect(correctLabel.textContent).toBe("Correct answer");
      expect(correctLabel.hasAttribute("aria-hidden")).toBe(false);
      expect(correctMark.querySelector('svg[data-icon="check"]')).not.toBeNull();

      const wrongMark = btns[1].querySelector(".choice-mark");
      const wrongLabel = wrongMark.querySelector(".sr-only");
      expect(btns[1].classList.contains("wrong")).toBe(true);
      expect(wrongLabel).not.toBeNull();
      expect(wrongLabel.textContent).toBe("Your answer — incorrect");
      expect(wrongLabel.hasAttribute("aria-hidden")).toBe(false);
      expect(wrongMark.querySelector('svg[data-icon="x"]')).not.toBeNull();
      expect(wrongMark.querySelector("svg").getAttribute("aria-hidden")).toBe("true");

      // Unmarked choices stay silent and every choice is disabled.
      btns.slice(2).forEach((b) => {
        expect(b.querySelector(".choice-mark").textContent).toBe("");
        expect(b.classList.contains("correct")).toBe(false);
        expect(b.classList.contains("wrong")).toBe(false);
      });
      btns.forEach((b) => expect(b.disabled).toBe(true));
    });

    it("labels a keyboard-picked choice marked via the picked class", () => {
      const session = { questions: [{ id: "q1", a: 0 }], i: 0, order: [0, 1, 2, 3] };
      const { ui, doc } = harness(session, { flagged: {} });
      const btns = addChoices(doc);
      btns[2].classList.add("picked");

      ui.markChoiceButtons({ id: "q1", a: 0 }, null);
      expect(btns[2].classList.contains("wrong")).toBe(true);
      expect(btns[2].querySelector(".choice-mark .sr-only").textContent).toBe("Your answer — incorrect");
    });
  });
});

describe("spoken choice order", () => {
  it("announces choice numbers in DISPLAY order, matching the rendered buttons", () => {
    const choices = ["Apple", "Banana", "Cherry", "Date"];
    const session = {
      questions: [{ id: "q1", q: "Pick one", a: 0, choices }],
      i: 0,
      timeLeft: 60,
    };
    const { ui, doc, speak } = renderHarness(session, { flagged: {} });

    ui.renderQuiz();

    expect(speak).toHaveBeenCalledTimes(1);
    const spoken = speak.mock.calls[0][0];

    // Buttons as the learner sees them (shuffle reversed the original indices).
    const rendered = [...doc.querySelectorAll("#choices .choice")].map((b) => ({
      num: b.querySelector(".choice-key").textContent,
      text: b.querySelector(".choice-text").textContent,
    }));
    expect(rendered).toEqual([
      { num: "1", text: "Date" },
      { num: "2", text: "Cherry" },
      { num: "3", text: "Banana" },
      { num: "4", text: "Apple" },
    ]);

    // Every number preceding a choice in the spoken text equals the number on
    // the rendered button showing that same choice — i.e. display order, not
    // the original q.choices array order.
    const expectedSpokenChoices = rendered.map((r) => `${r.num}. ${r.text}`).join(" ");
    expect(spoken).toContain(expectedSpokenChoices);
    expect(spoken).toContain("1. Date 2. Cherry 3. Banana 4. Apple");

    // Guard against the regression: original array order must NOT be spoken.
    expect(spoken).not.toContain("1. Apple 2. Banana 3. Cherry 4. Date");
    expect(spoken).not.toContain("1. Apple");
  });
});
