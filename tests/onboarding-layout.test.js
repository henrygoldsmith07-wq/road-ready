/* The first-run card once sized itself in viewport units inside a padded fixed
 * layer: min(94vw, 420px) ignored #onboarding's 18px padding, so on a 390px
 * phone the card (352.5px) was wider than the padded content box (339px) and
 * the layer gained ~14px of sideways scroll (measured live: clientWidth 375,
 * scrollWidth 389, max scrollLeft 14). jsdom has no layout engine, so pin the
 * two declarations that make the card size against the padded content box: a
 * definite inline track on #onboarding, and a container-relative (never vw)
 * width on .ob-card. e2e/app.spec.js guards the actual geometry in a browser. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CSS = readFileSync(fileURLToPath(new URL("../css/styles.css", import.meta.url)), "utf8");

function ruleBody(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = CSS.match(new RegExp(escaped + "\\s*\\{([^}]*)\\}"));
  // Strip comments so prose inside a rule cannot impersonate a declaration.
  return m ? m[1].replace(/\/\*[\s\S]*?\*\//g, "") : null;
}

describe("onboarding narrow-width layout", () => {
  it("#onboarding has one definite inline track: the padded content box", () => {
    const body = ruleBody("#onboarding");
    expect(body, "#onboarding rule not found in css/styles.css").toBeTruthy();
    expect(body).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  });

  it(".ob-card sizes against that track, never in viewport units", () => {
    const body = ruleBody(".ob-card");
    expect(body, ".ob-card rule not found in css/styles.css").toBeTruthy();
    const decls = body.split(";").map((d) => d.trim()).filter(Boolean);
    const width = decls.find((d) => d.startsWith("width:"));
    expect(width, ".ob-card width declaration not found").toBeTruthy();
    expect(width).toContain("100%");
    expect(width).not.toMatch(/vw/);
  });
});
