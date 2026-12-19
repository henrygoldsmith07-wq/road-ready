/* Study time is a measured value: it appears in Progress and is snapshotted
 * with real outcomes for calibration. A hidden tab still has an active view,
 * so the 1-second ticker must not bank time the learner did not spend. */
import { describe, it, expect } from "vitest";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const SCRIPTS = [...HTML.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
const HOOK = `window.__rrTest = { get state(){ return state; } };`;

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

const wait = (dom, ms) => new Promise((r) => dom.window.setTimeout(r, ms));
const hidden = (doc, value) => Object.defineProperty(doc, "hidden", { configurable: true, get: () => value });

describe("study time accounting", () => {
  it("only ticks while the tab is visible", async () => {
    const dom = boot();
    try {
      const doc = dom.window.document;
      const state = dom.window.__rrTest.state;
      doc.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-quiz"));
      const start = state.timeStudied || 0;

      hidden(doc, true);
      await wait(dom, 2300);
      const afterHidden = state.timeStudied || 0;
      expect(afterHidden, "hidden tab must not bank study time").toBe(start);

      hidden(doc, false);
      await wait(dom, 2300);
      expect(state.timeStudied || 0, "visible tab keeps ticking").toBeGreaterThan(start);
    } finally {
      dom.window.close();
    }
  }, 15_000);
});
