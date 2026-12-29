/* iOS home-screen app: `apple-mobile-web-app-status-bar-style: black-translucent`
 * draws the page over the whole screen, under the status bar (Apple's meta-tag
 * reference). Without viewport-fit=cover and safe-area padding the sticky topbar
 * sits behind the clock and the fixed bottom nav sits on the home indicator. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const at = (p) => fileURLToPath(new URL(p, ROOT));
const html = readFileSync(at("index.html"), "utf8");
const css = readFileSync(at("css/styles.css"), "utf8").replace(/\r\n/g, "\n");

function rule(selector) {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} rule present`).toBeGreaterThan(-1);
  const end = css.indexOf("}", start);
  return css.slice(start, end);
}

describe("iOS home-screen safe areas", () => {
  it("lets the page reach the screen edges so the insets exist", () => {
    const viewport = html.match(/<meta name="viewport" content="([^"]+)"/);
    expect(viewport, "viewport meta present").toBeTruthy();
    expect(viewport[1]).toContain("viewport-fit=cover");
  });

  it("keeps the translucent status bar it was designed for", () => {
    expect(html).toContain('apple-mobile-web-app-status-bar-style" content="black-translucent"');
  });

  it("pads the sticky topbar and the fixed nav out of the status bar and home indicator", () => {
    expect(rule(".topbar")).toContain("env(safe-area-inset-top");
    expect(rule(".bottom-nav")).toContain("env(safe-area-inset-bottom");
  });

  it("keeps toasts, the onboarding dialog and the skip link inside the safe area", () => {
    expect(rule("#toasts")).toContain("env(safe-area-inset-top");
    expect(rule("#onboarding")).toContain("env(safe-area-inset-top");
    expect(rule("#onboarding")).toContain("env(safe-area-inset-bottom");
    expect(rule(".skip-link:focus")).toContain("env(safe-area-inset-top");
  });

  it("insets the page column from the landscape notch", () => {
    expect(rule("#app")).toContain("env(safe-area-inset-left");
    expect(rule("#app")).toContain("env(safe-area-inset-right");
  });
});
