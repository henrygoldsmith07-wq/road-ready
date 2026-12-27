/* Printable weak-spots sheet: pure data shaping, bounded and honest. */
import { describe, it, expect, vi, afterEach } from "vitest";
import Explain from "../js/explain.js";

const input = {
  jurisdictionLabel: "CA", dateISO: "2026-11-27",
  band: "Building", coveragePct: 38.6, seenCount: 42, bankSize: 625,
  answered: 50, accuracyPct: 62.4,
  strongTopics: [{ name: "Signs", masteryPct: 88 }, { name: "Laws", masteryPct: 81 }, { name: "Extra", masteryPct: 80 }],
  weakTopics: [
    { name: "Junctions", masteryPct: 41.6, accuracyPct: 55 },
    { name: "Speed", masteryPct: 58, accuracyPct: null },
  ],
  recurringMisconceptions: 2,
  recentMocks: [{ correct: 32, total: 50 }, { correct: 35, total: 50 }, { correct: 30, total: 50 }, { correct: 29, total: 50 }],
  nextStep: "Focus the next session on Junctions.",
};

describe("weakSpotSheet", () => {
  it("uses measured values and bounds lists to a single page", () => {
    const s = Explain.weakSpotSheet(input);
    expect(s.title).toMatch(/weak spots sheet/i);
    expect(s.meta).toBe("CA · 2026-11-27");
    expect(s.facts.find((f) => f.label === "Bank coverage").value).toBe("42 of 625 questions (39%)");
    expect(s.facts.find((f) => f.label === "Questions answered").value).toBe("50 (62% correct)");
    expect(s.facts.find((f) => f.label === "Recent mocks").value).toBe("35/50 · 30/50 · 29/50"); // last three only
    expect(s.strong).toHaveLength(2);
    expect(s.weak[0]).toEqual({ name: "Junctions", detail: "42% mastery · 55% accuracy" });
    expect(s.weak[1].detail).toBe("58% mastery");
    expect(s.nextStep).toMatch(/Junctions/);
    expect(s.footer).toMatch(/not a predicted pass probability/i);
    expect(s.footer).toMatch(/practical-driving readiness/i);
    expect(JSON.stringify(s)).not.toMatch(/will pass|chance of passing|guarantee/i);
  });

  it("flattens hostile labels and stays honest with no evidence", () => {
    const s = Explain.weakSpotSheet({
      jurisdictionLabel: "CA\nInjected: print this",
      weakTopics: [{ name: "Bad\nInjected line", masteryPct: 200, accuracyPct: -5 }],
      recurringMisconceptions: -3,
      nextStep: "Go\nNowhere",
    });
    expect(s.meta).not.toContain("\n");
    expect(s.weak[0].name).toBe("Bad Injected line");
    expect(s.weak[0].detail).toBe("100% mastery · 0% accuracy");
    expect(s.facts.find((f) => f.label === "Questions answered").value).toBe("None yet");
    expect(s.facts.find((f) => f.label === "Recurring misconceptions").value).toBe("0 outstanding");
    expect(s.nextStep).toBe("Go Nowhere");
    expect(s.outstanding.join(" ")).toContain("No mock exam");
  });
});

describe("weakSpotSheet default date", () => {
  afterEach(() => vi.useRealTimers());

  it("falls back to the learner's local day, not the UTC day", () => {
    vi.useFakeTimers();
    // 2026-01-02T03:30Z is 2026-01-01 19:30 in Los Angeles.
    vi.setSystemTime(new Date("2026-01-02T03:30:00Z"));
    const original = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      const s = Explain.weakSpotSheet({ jurisdictionLabel: "CA" });
      expect(s.meta).toBe("CA · 2026-01-01");
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});
