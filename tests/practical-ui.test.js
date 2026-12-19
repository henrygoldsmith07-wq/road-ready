/* Drive Log UI: each delete button needs a distinct accessible name. */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import Core from "../js/core.js";

const UI_SRC = readFileSync(fileURLToPath(new URL("../js/practical-ui.js", import.meta.url)), "utf8");

const DAY_1 = Date.parse("2026-08-23T12:00:00Z");
const DAY_2 = Date.parse("2026-08-24T12:00:00Z");

function makePractical() {
  const log = [
    { date: DAY_1, minutes: 45, conditions: ["dry"], roadTypes: ["urban"], skills: { mirrors: "good" }, notes: "first" },
    { date: DAY_2, minutes: 60, conditions: ["wet"], roadTypes: ["urban"], skills: { mirrors: "ok" }, notes: "second" },
  ];
  const state = { practical: { log }, settings: { statePack: "UK" } };
  const dom = new JSDOM(`
    <div id="view-practical"></div>
    <span id="drTheory"></span><span id="drPractical"></span>
    <div id="nextFocus"></div><ul id="sessionList"></ul>
    <input id="plDate" />
  `, { url: "https://example.test/" });
  // Classic-script module: hand it the JSDOM window/document as bare globals.
  const run = new Function("window", "document", `${UI_SRC}; return window.RoadReadyPracticalUI;`);
  const ui = run(dom.window, dom.window.document);
  const save = vi.fn();
  ui.init({
    Core,
    form: { conditions: new Set(), roadTypes: new Set(), skills: {} },
    getState: () => state,
    save,
    render: () => ui.render(),
    toast: vi.fn(),
    todayStr: () => "2026-08-25",
    readiness: () => 0.84,
  });
  return { dom, ui, log, save };
}

describe("practical-ui Drive Log delete buttons", () => {
  it("gives every row a distinct accessible name including its date", () => {
    const { dom, ui, log } = makePractical();
    ui.render();
    const doc = dom.window.document;
    const rows = [...doc.querySelectorAll("#sessionList .pl-session")];
    expect(rows).toHaveLength(2);
    const labels = rows.map((row) => row.querySelector(".pl-del").getAttribute("aria-label"));
    // The history is rendered newest-first.
    const expectedDates = log.slice().reverse().map((s) => new Date(s.date).toLocaleDateString());
    expect(labels).toEqual(expectedDates.map((d) => `Delete session from ${d}`));
    // Two different sessions must never produce the same screen-reader name.
    expect(new Set(labels).size).toBe(2);
    // Short visible copy is unchanged; the extra context is a11y-only.
    for (const row of rows) expect(row.querySelector(".pl-del").textContent).toBe("Delete");
  });

  it("keeps the confirmation copy and deletes the row it names", () => {
    const { dom, ui, log, save } = makePractical();
    const confirm = vi.fn(() => true);
    dom.window.confirm = confirm;
    ui.render();
    const buttons = [...dom.window.document.querySelectorAll("#sessionList .pl-del")];
    // Rows are newest-first, so the second button deletes log entry 0.
    buttons[1].click();
    expect(confirm).toHaveBeenCalledWith(
      "Delete this logged session? Its ratings and instructor notes are removed permanently.",
    );
    expect(log.map((s) => s.date)).toEqual([DAY_2]);
    expect(save).toHaveBeenCalledOnce();
  });
});
