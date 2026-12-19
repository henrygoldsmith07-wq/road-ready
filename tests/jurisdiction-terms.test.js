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
const HOOK = `window.__rrTest = { get state(){ return state; }, countryForPack: (id) => countryForPack(id), termsForPack: (id) => termsForPack(id), obRender: () => obRender() };`;

function boot() {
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
  const bundle = SCRIPTS.map((src) => {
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
