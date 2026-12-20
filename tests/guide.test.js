import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import Jur from "../js/jurisdictions.js";
import UK from "../js/packs/uk.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = readFileSync(fileURLToPath(new URL("../js/guide.js", import.meta.url)), "utf8");

function makeGuide() {
  const dom = new JSDOM(`
    <p id="guideSubtitle"></p>
    <p id="guideSourcesHint">Default source hint</p>
    <input id="ruleSearch" placeholder="Try a rule, topic or road sign…">
    <div id="guideUs"></div>
    <div id="guideGb" hidden></div>
  `);
  new Function("window", "document", SRC)(dom.window, dom.window.document);
  return dom;
}

describe("jurisdiction-native guide", () => {
  it("shows only the U.S. guide for a U.S. jurisdiction", () => {
    const dom = makeGuide();
    dom.window.RoadReadyGuide.apply({
      country: { guide: { scope: "us", subtitle: "US guide" } },
      sourceRegistry: {},
    });
    expect(dom.window.document.getElementById("guideUs").hidden).toBe(false);
    expect(dom.window.document.getElementById("guideGb").hidden).toBe(true);
    expect(dom.window.document.getElementById("guideSubtitle").textContent).toBe("US guide");
  });

  it("the GB practical-test link goes to official GOV.UK guidance", () => {
    /* It used to be href="#": a link labelled "official" that went nowhere. */
    const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
    const link = html.match(/id="gbPracticalSource"[^>]*href="([^"]+)"/);
    expect(link).toBeTruthy();
    expect(link[1]).toBe("https://www.gov.uk/driving-test/what-happens-during-test");
  });

  it("hides U.S. content for Great Britain", () => {
    const dom = makeGuide();
    dom.window.RoadReadyGuide.apply({
      country: { guide: { scope: "gb", subtitle: "GB guide" } },
    });
    expect(dom.window.document.getElementById("guideUs").hidden).toBe(true);
    expect(dom.window.document.getElementById("guideGb").hidden).toBe(false);
  });

  it("uses the source explanation declared by the selected jurisdiction", () => {
    const dom = makeGuide();
    const hint = dom.window.document.getElementById("guideSourcesHint");

    dom.window.RoadReadyGuide.apply({ country: Jur.JURISDICTIONS.us });
    expect(hint.textContent).toBe(Jur.JURISDICTIONS.us.guide.sourceHint);
    expect(hint.textContent).toContain("composite U.S. bank");

    dom.window.RoadReadyGuide.apply({ country: Jur.JURISDICTIONS.uk });
    expect(hint.textContent).toBe(Jur.JURISDICTIONS.uk.guide.sourceHint);
    expect(hint.textContent).toContain("official GOV.UK guidance");
    expect(hint.textContent).not.toContain("composite U.S. bank");
  });

  it("swaps search examples by jurisdiction without clearing the query", () => {
    const dom = makeGuide();
    const input = dom.window.document.getElementById("ruleSearch");
    input.value = "roundabout";

    dom.window.RoadReadyGuide.apply({ country: Jur.JURISDICTIONS.uk });
    expect(input.placeholder).toBe(Jur.JURISDICTIONS.uk.guide.ruleSearchPlaceholder);
    expect(input.placeholder).toContain("seat belt");
    expect(input.placeholder).not.toContain("right on red");
    expect(input.value).toBe("roundabout");

    dom.window.RoadReadyGuide.apply({ country: Jur.JURISDICTIONS.us });
    expect(input.placeholder).toBe(Jur.JURISDICTIONS.us.guide.ruleSearchPlaceholder);
    expect(input.placeholder).toContain("right on red");
    expect(input.value).toBe("roundabout");
  });

  it("keeps the GB source note grammatical and named to its official document", () => {
    expect(UK.note).toContain("The Highway Code");
    expect(UK.note).not.toContain("the The Highway Code");
  });
});
