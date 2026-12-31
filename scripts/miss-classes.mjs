#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
/* Miss-class check (Henry, 31 Dec 2026): one script that guards the classes of
 * miss Road Ready has already shipped once, so a review is "run this, read
 * pass/fail" instead of re-deciding these by hand.
 *   1. Hard-coded colours outside the theme token blocks.
 *   2. Contrast: the token pairings the UI renders must clear AA 4.5:1 in both themes.
 *   3. Views rendered in index.html that no showView() call ever mounts.
 *   4. Files or icons the shell or manifest name that do not exist (no dead artefacts).
 * Run: node scripts/miss-classes.mjs
 */
const css = fs.readFileSync(path.join(ROOT, "css", "styles.css"), "utf8");
const problems = [];

function tokens(selector) {
  const i = css.indexOf(selector + " {");
  if (i < 0) return {};
  const body = css.slice(i, css.indexOf("}", i));
  const out = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const dark = tokens(":root");
const light = tokens('html[data-theme="light"]');
const themes = { dark, light };

const hex = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
function lum(h) {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

let scan = css;
for (const sel of [":root {", 'html[data-theme="light"] {']) {
  const start = css.indexOf(sel);
  if (start < 0) continue;
  const end = css.indexOf("}", start) + 1;
  scan = scan.slice(0, start) + " ".repeat(end - start) + scan.slice(end);
}
const ALLOWED = { "#0b0b0d": "hazard stage ground", "#d97706": "warning toast border", "#4c9aff": "var(--accent, ...) focus-ring fallback" };
for (const m of scan.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
  if (!ALLOWED[m[0].toLowerCase()]) problems.push("hard-coded colour " + m[0] + " outside the token blocks (css/styles.css)");
}

const PAIRS = [["text","bg"],["text","card"],["text","card2"],["muted","bg"],["muted","card"],["nav-label","bg"],["brand-ink","brand"],["ok","card"],["bad","card"],["warn","card"]];
for (const [name, t] of Object.entries(themes)) {
  for (const [fg, bg] of PAIRS) {
    const a = t[fg] || dark[fg], b = t[bg] || dark[bg];
    if (!hex(a) || !hex(b)) { problems.push(name + ": token pair " + fg + "/" + bg + " is not hex (" + a + " on " + b + ")"); continue; }
    const r = ratio(a, b);
    if (r < 4.5) problems.push(name + ": " + fg + " on " + bg + " is " + r.toFixed(2) + ":1 below AA 4.5");
  }
}

// 3. Views rendered but never mounted: every view section needs a showView() call.
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const viewIds = [...html.matchAll(/<section class="view" id="view-([a-z]+)"/g)].map((m) => m[1]);
let jsAll = "";
for (const f of fs.readdirSync(path.join(ROOT, "js"))) if (f.endsWith(".js")) jsAll += fs.readFileSync(path.join(ROOT, "js", f), "utf8");
for (const v of viewIds) {
  if (!jsAll.includes(String.fromCharCode(34) + v + String.fromCharCode(34))) problems.push("view-" + v + " exists in index.html but no showView call mounts it");
}
// 4. Artefacts named in the shell or manifest that do not exist on disk.
for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
  const ref = m[1].replace(/^\.\//, "");
  if (!ref || ref.startsWith("http") || ref.startsWith("data:")) continue;
  if (!fs.existsSync(path.join(ROOT, ref))) problems.push("index.html names " + ref + " which is not in the repo");
}
try {
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  for (const icon of mf.icons || []) {
    const src = String(icon.src).replace(/^\.\//, "");
    if (!fs.existsSync(path.join(ROOT, src))) problems.push("manifest names icon " + src + " which is not in the repo");
  }
} catch (e) { problems.push("manifest.webmanifest could not be parsed: " + e.message); }
if (problems.length) {
  console.error("miss-classes: FAIL" + String.fromCharCode(10) + problems.map((p) => " - " + p).join(String.fromCharCode(10)));
  process.exit(1);
}
console.log("miss-classes: OK - no hard-coded colours outside the tokens, " + PAIRS.length + " contrast pairs clear AA in both themes, " + viewIds.length + " views all mounted, every named file exists");
