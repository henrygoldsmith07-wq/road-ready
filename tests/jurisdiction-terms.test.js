/* Jurisdiction resolution must come from one module. The first-run welcome
 * toast composes countryForPack() with termsForPack(); when the no-arg
 * country lookup fell back to the launch jurisdiction, a Great Britain
 * learner was told "Studying the United States Highway Code for the DVSA
 * theory test" — the wrong country next to the right exam terms. Pin the
 * convention: a no-arg call resolves the selected pack, exactly like
 * termsForPack and hazardInfoForPack already did. */
import { describe, it, expect } from "vitest";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const SCRIPTS = [...HTML.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
const HOOK = `window.__rrTest = { get state(){ return state; }, countryForPack: (id) => countryForPack(id), termsForPack: (id) => termsForPack(id), topicDescriptionForPack: (id, packId) => topicDescriptionForPack(id, packId), startSetup: (mode) => startSetup(mode), renderHome: () => renderHome(), renderStateFacts: () => renderStateFacts(), obRender: () => obRender() };`;

function boot({ withUkPack = false } = {}) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => {
    if (e && e.message && /scrollTo|scrollIntoView/.test(e.message)) return;
    throw e;
  });
  const dom = new JSDOM(HTML, {
    url: "http://localhost/", runScripts: "outside-only",
    pretendToBeVisual: true, virtualConsole: vc,
  });
  if (!dom.window.matchMedia) {
    dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  }
  if (!dom.window.requestIdleCallback) {
    dom.window.requestIdleCallback = (cb) => dom.window.setTimeout(() => cb({ timeRemaining: () => 50 }), 0);
  }
  const sources = [...SCRIPTS];
  if (withUkPack) sources.splice(sources.indexOf("js/state-packs.js"), 0, "js/packs/uk.js");
  const bundle = sources.map((src) => {
    const raw = readFileSync(fileURLToPath(new URL(`../${src}`, import.meta.url)), "utf8");
    const code = src === "js/app.js" ? raw.replace(/init\(\);\s*$/, `${HOOK}\ninit();\n`) : raw;
    return `\n;/* ---- ${src} ---- */\n${code}`;
  }).join("\n");
  dom.window.eval(bundle);
  return dom;
}

describe("jurisdiction resolution follows the selected pack", () => {
  it("no-arg countryForPack and termsForPack resolve the same module for Great Britain", () => {
    const dom = boot();
    try {
      const t = dom.window.__rrTest;
      t.state.settings.statePack = "UK";
      const country = t.countryForPack();
      const terms = t.termsForPack();
      expect(country.name).toBe("Great Britain");
      expect(terms.agencyShort).toBe("DVSA");
      expect(terms.examName).toBe("theory test");
      expect(terms.rulesLabel).toBe("Highway Code Rules");
      // Same module object, not a mix of two jurisdictions.
      expect(country.terminology).toBe(terms);
    } finally {
      dom.window.close();
    }
  });

  it("keeps the launch-jurisdiction fallback for the generic pack", () => {
    const dom = boot();
    try {
      const t = dom.window.__rrTest;
      t.state.settings.statePack = "generic";
      expect(t.countryForPack().name).toBe("United States");
      expect(t.termsForPack().agencyShort).toBe("DMV");
    } finally {
      dom.window.close();
    }
  });

  it("resolves a U.S. state pack to the United States module", () => {
    const dom = boot();
    try {
      const t = dom.window.__rrTest;
      t.state.settings.statePack = "CA";
      expect(t.countryForPack().name).toBe("United States");
      expect(t.termsForPack().agencyShort).toBe("DMV");
    } finally {
      dom.window.close();
    }
  });

  it("an explicit pack id still wins over the selected pack", () => {
    const dom = boot();
    try {
      const t = dom.window.__rrTest;
      t.state.settings.statePack = "UK";
      expect(t.countryForPack("CA").name).toBe("United States");
      expect(t.countryForPack("UK").name).toBe("Great Britain");
      expect(t.termsForPack("UK").agencyShort).toBe("DVSA");
    } finally {
      dom.window.close();
    }
  });

  it("renders jurisdiction-native topic helper copy in Practice and Home", () => {
    const dom = boot();
    try {
      const t = dom.window.__rrTest;
      const doc = dom.window.document;
      t.state.settings.statePack = "UK";
      t.startSetup("practice");
      expect(doc.getElementById("setupList").textContent).toContain("Lines, arrows, cycle and bus lanes");
      expect(doc.getElementById("setupList").textContent).toContain("Checks, tyres, ABS, and maintenance");
      expect(doc.getElementById("setupList").textContent).not.toContain("HOV");
      t.renderHome();
      expect(doc.getElementById("topicGrid").textContent).toContain("Lines, arrows, cycle and bus lanes");
      expect(doc.getElementById("topicGrid").textContent).not.toContain("HOV");
      expect(t.topicDescriptionForPack("signs")).toBe("Shapes, colours, and meanings");
      expect(t.topicDescriptionForPack("row")).toBe("Who goes first at junctions and crossings");
      expect(t.topicDescriptionForPack("safety")).toBe("Seat belts, night driving, crashes, skids");
      expect(t.topicDescriptionForPack("vulnerable")).toBe("Pedestrians, cyclists, motorcyclists, animals");
      expect(t.topicDescriptionForPack("speed")).toBe("Limits, safe speeds, following distance");
      expect(t.topicDescriptionForPack("not-a-topic")).toBe("");

      t.state.settings.statePack = "CA";
      t.startSetup("practice");
      expect(doc.getElementById("setupList").textContent).toContain("Lines, arrows, bike and HOV lanes");
      expect(doc.getElementById("setupList").textContent).toContain("Checks, tires, ABS, and maintenance");
    } finally {
      dom.window.close();
    }
  });

  it("labels the GB breath-alcohol fact without changing U.S. BAC wording or the query", () => {
    const dom = boot({ withUkPack: true });
    try {
      const t = dom.window.__rrTest;
      const doc = dom.window.document;
      const input = doc.getElementById("ruleSearch");
      input.value = "roundabout";
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));

      t.state.settings.statePack = "UK";
      t.renderStateFacts();
      let rows = Array.from(doc.querySelectorAll("#stateFacts .fact-row"));
      expect(rows[0].textContent).toContain("Breath-alcohol limit");
      expect(rows[0].textContent).toContain("35 microgrammes per 100ml breath");
      expect(rows[0].textContent).not.toContain("Adult BAC limit");
      expect(input.value).toBe("roundabout");

      t.state.settings.statePack = "CA";
      t.renderStateFacts();
      rows = Array.from(doc.querySelectorAll("#stateFacts .fact-row"));
      expect(rows[0].textContent).toContain("Adult BAC limit");
      expect(rows[0].textContent).toContain("0.08%");
      expect(input.value).toBe("roundabout");
    } finally {
      dom.window.close();
    }
  });

  it("renders the GB fog fact with a native label and preserves the query", () => {
    const dom = boot({ withUkPack: true });
    try {
      const t = dom.window.__rrTest;
      const doc = dom.window.document;
      const input = doc.getElementById("ruleSearch");
      input.value = "roundabout";
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));

      t.state.settings.statePack = "UK";
      t.renderStateFacts();
      const rows = Array.from(doc.querySelectorAll("#stateFacts .fact-row"));
      const fogRow = rows.find((row) => row.textContent.includes("Motorway driving in fog"));
      expect(fogRow).toBeTruthy();
      expect(fogRow.textContent).toContain("stop inside the clear distance ahead");
      expect(doc.getElementById("stateFacts").textContent).not.toContain("Motorway Poor Visibility");
      expect(doc.getElementById("stateFacts").textContent).not.toContain("Speed Visibility Cap");
      expect(doc.getElementById("stateFacts").textContent).not.toContain("must not drive at 40 mph or more");
      expect(input.value).toBe("roundabout");

      t.state.settings.statePack = "CA";
      t.renderStateFacts();
      expect(doc.getElementById("stateFacts").textContent).not.toContain("Motorway driving in fog");
      expect(input.value).toBe("roundabout");
    } finally {
      dom.window.close();
    }
  });

  it("uses the selected exam name for the onboarding date label without clearing the date", () => {
    const dom = boot();
    try {
      const t = dom.window.__rrTest;
      const input = dom.window.document.getElementById("obTestDate");
      const label = dom.window.document.getElementById("obTestDateLabel");
      input.value = "2027-04-15";

      t.state.settings.statePack = "UK";
      t.obRender();
      expect(label.textContent).toBe("Theory test date");
      expect(input.getAttribute("aria-label")).toBe("Theory test date");
      expect(input.value).toBe("2027-04-15");

      t.state.settings.statePack = "CA";
      t.obRender();
      expect(label.textContent).toBe("Knowledge test date");
      expect(input.getAttribute("aria-label")).toBe("Knowledge test date");
      expect(input.value).toBe("2027-04-15");
    } finally {
      dom.window.close();
    }
  });
});
