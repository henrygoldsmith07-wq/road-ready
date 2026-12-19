/* Home-screen copy must come from the jurisdiction module, not from
 * hardcoded UI branches. Found by walking first run as a Great Britain
 * learner in a real browser: the hero read "walk into your DVSA with
 * confidence" (the DVSA is an agency, not a place a learner walks into) and
 * the hazard label nested parentheses — "Spot developing hazards early
 * (core section of your theory test (real test: 14 clips, 44/75))".
 * Pin the module-driven wording for both shipped jurisdictions. */
import { describe, it, expect } from "vitest";
import Core from "../js/core.js";
import Jur from "../js/jurisdictions.js";

const us = Jur.JURISDICTIONS.us;
const uk = Jur.JURISDICTIONS.uk;

describe("home hero sub-line follows the selected jurisdiction", () => {
  it("a Great Britain learner walks into the theory test, not the DVSA", () => {
    const line = Core.heroSubLine(uk.terminology, { answered: 0, passedMock: false });
    expect(line).toBe("Study a little every day and walk into your theory test with confidence.");
    expect(line).not.toContain("DVSA");
  });

  it("a U.S. learner keeps the DMV wording", () => {
    expect(Core.heroSubLine(us.terminology, { answered: 0, passedMock: false }))
      .toBe("Study a little every day and walk into your DMV with confidence.");
  });

  it("falls back to agencyShort, then to a generic test, when a module declares no heroWalkInto", () => {
    expect(Core.heroSubLine({ agencyShort: "DMV" }, { answered: 0 }))
      .toBe("Study a little every day and walk into your DMV with confidence.");
    expect(Core.heroSubLine(null, { answered: 0 }))
      .toBe("Study a little every day and walk into your test with confidence.");
  });

  it("keeps the post-first-answer lines unchanged", () => {
    expect(Core.heroSubLine(uk.terminology, { answered: 5, passedMock: true }))
      .toBe("You've passed a practice mock exam — keep drilling to stay sharp.");
    expect(Core.heroSubLine(uk.terminology, { answered: 5, passedMock: false }))
      .toBe("Keep going — review your weak spots and drill the questions you missed.");
  });
});

describe("home hazard tag derives from the jurisdiction module", () => {
  it("Great Britain names the real scored section without nested parentheses", () => {
    const tag = Core.hazardTagLine(uk.hazardPerception);
    expect(tag).toBe("core section of your theory test — real test: 14 clips, 44/75");
    expect(tag).not.toContain("(");
  });

  it("the U.S. tag keeps the bonus-training honesty note", () => {
    expect(Core.hazardTagLine(us.hazardPerception))
      .toBe("bonus training — not part of most U.S. knowledge exams");
  });

  it("falls back to positioning, then a generic word, when a module declares no tagline", () => {
    expect(Core.hazardTagLine({ includedInExam: true, positioning: "core section" })).toBe("core section");
    expect(Core.hazardTagLine(null)).toBe("training");
  });
});
