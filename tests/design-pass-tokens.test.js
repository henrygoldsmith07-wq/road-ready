/* Design bar (29 Dec 2026): one accent colour per screen, big numerals,
 * soft shadows. These are the tokens that carry it; the home-screen audit is
 * in DESIGN_RULES.md. Pinned here so a later palette edit cannot quietly drop
 * the accent back to a neutral. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const at = (p) => fileURLToPath(new URL(p, ROOT));
const css = readFileSync(at("css/styles.css"), "utf8").replace(/\r\n/g, "\n");

function rule(selector) {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} rule present`).toBeGreaterThan(-1);
  const end = css.indexOf("}", start);
  return css.slice(start, end);
}

describe("design-pass tokens", () => {
  it("defines the hazard-lamp accent and its ink, in both themes' root", () => {
    const root = rule(":root");
    expect(root).toContain("--brand: #f0b429;");
    expect(root).toContain("--brand-ink: #17130a;");
  });

  it("paints the one primary action and the daily-goal fill with the accent", () => {
    expect(rule(".btn.primary")).toContain("background: var(--brand)");
    expect(rule(".dg-bar-fill")).toContain("background: var(--brand)");
  });

  it("gives cards a soft two-layer shadow on top of the edge", () => {
    expect(rule(".card")).toContain("var(--shadow-card)");
    expect(css).toContain("--shadow-card: 0 1px 2px rgba(0, 0, 0, 0.35), 0 10px 24px rgba(0, 0, 0, 0.22);");
    expect(css).toContain("--shadow-card: 0 1px 2px rgba(16, 16, 18, 0.06), 0 8px 20px rgba(16, 16, 18, 0.06);");
  });

  it("sets the stat and verdict numerals big and tabular", () => {
    expect(rule(".stat span")).toContain("font-size: 28px");
    expect(rule(".stat span")).toContain("tabular-nums");
    expect(rule(".ov-pts")).toContain("font-size: 44px");
  });
});
