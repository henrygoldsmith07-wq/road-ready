/* localStorage migration & versioning */
import { describe, it, expect } from "vitest";
import Core from "../js/core.js";

describe("state migration", () => {
  it("legacy v1 payload (no version marker) migrates cleanly to v2", () => {
    const legacy = {
      qstats: { sg01: { seen: 3, correct: 2, wrong: 1 } },
      flagged: { sg02: true },
      exams: [{ date: 1700000000000, label: "Mock Exam", pct: 0.9, correct: 18, total: 20, pass: true }],
      answered: 42,
      correctCount: 30,
      streak: { count: 4, last: "2026-08-20" },
      fcKnown: { stop: true },
      achievements: { "first-steps": 1700000000000 },
      xp: 260,
      timeStudied: 900,
      hazardBest: 12,
      settings: { passMark: 0.75, theme: "light" },
      todayDate: "2026-08-21",
      todayCount: 7,
    };
    const m = Core.migrateState(legacy);
    expect(m.warnings).toEqual([]);
    expect(m.state.v).toBe(Core.SCHEMA_VERSION);
    // data preserved
    expect(m.state.answered).toBe(42);
    expect(m.state.qstats.sg01.seen).toBe(3);
    expect(m.state.xp).toBe(260);
    expect(m.state.streak.count).toBe(4);
    expect(m.state.settings.passMark).toBe(0.75);
    expect(m.state.settings.theme).toBe("light");
    // v2 additions
    expect(m.state.settings.statePack).toBe("generic");
    expect(m.state.daily).toEqual({});
    expect(m.state.todayDate).toBeUndefined(); // transient fields dropped
  });

  it("current-version payloads round-trip unchanged", () => {
    const s = Core.defaultState();
    s.answered = 5;
    s.qstats.a1 = { seen: 2, correct: 1, wrong: 1 };
    const m = Core.migrateState(s);
    expect(m.warnings).toEqual([]);
    expect(m.state.answered).toBe(5);
    expect(m.state.qstats.a1.sched.ef).toBe(2.5); // sched normalized in
  });

  it("weakness-centre snoozes default, survive and stay bounded", () => {
    // legacy payloads gain an empty map
    const legacy = Core.migrateState({ answered: 1 });
    expect(legacy.state.reviewSnoozed).toEqual({});
    // valid entries survive, junk is dropped
    const m = Core.migrateState(Object.assign(Core.defaultState(), {
      reviewSnoozed: {
        "misconception:junction-priority": 1700000000000,
        "overdue:sign-shape": "not-a-time",
        x: -5,
      },
    }));
    expect(m.state.reviewSnoozed).toEqual({ "misconception:junction-priority": 1700000000000 });
    // the map cannot grow without bound — newest 200 win
    const big = {};
    for (let i = 1; i <= 205; i++) big[`overdue:c${i}`] = i;
    const capped = Core.migrateState(Object.assign(Core.defaultState(), { reviewSnoozed: big }));
    expect(Object.keys(capped.state.reviewSnoozed)).toHaveLength(200);
    expect(capped.state.reviewSnoozed["overdue:c1"]).toBeUndefined();
    expect(capped.state.reviewSnoozed["overdue:c205"]).toBe(205);
  });

  it("future versions are flagged, not destroyed", () => {
    const future = Object.assign(Core.defaultState(), { v: 99, brandNewField: { a: 1 } });
    const m = Core.migrateState(future);
    expect(m.warnings.some((w) => w.startsWith("future-version"))).toBe(true);
    expect(m.state.answered).toBe(0);
  });

  it("corrupt JSON yields a fresh state with a warning", () => {
    const m = Core.migrateState("{not json!!");
    expect(m.warnings).toContain("corrupt-json");
    expect(m.state.v).toBe(Core.SCHEMA_VERSION);
  });

  it("garbage payloads never throw", () => {
    expect(() => Core.migrateState(null)).not.toThrow();
    expect(() => Core.migrateState(42)).not.toThrow();
    expect(() => Core.migrateState([1, 2])).not.toThrow();
    expect(() => Core.migrateState({ qstats: { x: "junk" }, settings: { passMark: 99 } })).not.toThrow();
  });

  it("sanitizer clamps corrupt numbers and types", () => {
    const m = Core.migrateState({
      v: 2,
      answered: -5,
      correctCount: 999,
      xp: "lots",
      hazardBest: 400,
      exams: [{ date: "nope", pct: 7, correct: -1, total: 0, pass: "yes" }, "junk-entry"],
      settings: { passMark: 4, examLen: 1000, theme: "solarized" },
      streak: "three",
    });
    expect(m.state.answered).toBe(0);
    expect(m.state.correctCount).toBe(0); // clamped to ≤ answered
    expect(m.state.xp).toBe(0);
    expect(m.state.hazardBest).toBeLessThanOrEqual(75);
    expect(m.state.exams.length).toBe(1); // non-objects dropped
    expect(m.state.exams[0].pass).toBe(false);
    expect(m.state.settings.passMark).toBeGreaterThanOrEqual(0.5);
    expect(m.state.settings.examLen).toBeLessThanOrEqual(100);
    expect(m.state.settings.theme).toBe("dark");
    expect(m.state.streak.count).toBe(0);
  });

  it("qstats correct/wrong can never exceed the recorded attempts", () => {
    const m = Core.migrateState({
      v: Core.SCHEMA_VERSION,
      qstats: {
        inflated: { seen: 1, correct: 100, wrong: 0 },
        both: { seen: 5, correct: 3, wrong: 4 },
        normal: { seen: 4, correct: 3, wrong: 1 },
      },
    });
    // A lone sighting must not survive as 100 correct answers (100% accuracy
    // from one look), and outcomes must fit inside the attempt count.
    expect(m.state.qstats.inflated).toMatchObject({ seen: 1, correct: 1, wrong: 0 });
    expect(m.state.qstats.both).toMatchObject({ seen: 5, correct: 3, wrong: 2 });
    expect(m.state.qstats.normal).toMatchObject({ seen: 4, correct: 3, wrong: 1 });
  });

  it("caps the study/analytics collections like every sibling list", () => {
    const s = Core.defaultState();
    s.practical.log = Array.from({ length: Core.MAX_PRACTICAL_LOG + 20 }, (_, i) => ({
      date: i, minutes: 10, conditions: [], roadTypes: [], skills: { "roundabout-entry-lane": "good" }, notes: "",
    }));
    s.study.retentionLog = Array.from({ length: Core.MAX_RETENTION_LOG + 20 }, (_, i) => ({ qid: `q${i}`, askedAt: i, right: true }));
    s.outcomes = Array.from({ length: Core.MAX_OUTCOMES + 20 }, (_, i) => ({ date: i, progressPct: 50 }));
    s.predictions = Array.from({ length: Core.MAX_PREDICTIONS + 20 }, (_, i) => ({ id: `p${i}` }));
    const m = Core.migrateState(s).state;
    expect(m.practical.log).toHaveLength(Core.MAX_PRACTICAL_LOG);
    expect(m.study.retentionLog).toHaveLength(Core.MAX_RETENTION_LOG);
    expect(m.outcomes).toHaveLength(Core.MAX_OUTCOMES);
    expect(m.predictions).toHaveLength(Core.MAX_PREDICTIONS);
    // The most recent entries are the ones kept.
    expect(m.study.retentionLog.at(-1).qid).toBe(`q${Core.MAX_RETENTION_LOG + 19}`);
    expect(m.predictions.at(-1).id).toBe(`p${Core.MAX_PREDICTIONS + 19}`);
  });

  it("ignores prototype-polluting keys in imported settings and reminders", () => {
    const raw = JSON.parse('{"v":2,"settings":{"__proto__":{"polluted":"yes"},"constructor":{"x":1},"prototype":{"y":2},"theme":"light","reminder":{"__proto__":{"polluted":"yes"},"enabled":true,"time":"08:30"}}}');
    const m = Core.migrateState(raw);
    expect(Object.prototype.polluted).toBeUndefined();
    expect(({}).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(m.state.settings)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(m.state.settings.reminder)).toBe(Object.prototype);
    expect(m.state.settings.theme).toBe("light");
    expect(m.state.settings.reminder.enabled).toBe(true);
    expect(m.state.settings.reminder.time).toBe("08:30");

    const r = Core.sanitizeReminder(JSON.parse('{"__proto__":{"polluted":"yes"},"enabled":true,"time":"07:45"}'));
    expect(Object.prototype.polluted).toBeUndefined();
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
    expect(r.time).toBe("07:45");
  });

  it("JSON string input works (as stored in localStorage)", () => {
    const s = Core.defaultState();
    s.flagged.sg09 = true;
    const m = Core.migrateState(JSON.stringify(s));
    expect(m.state.flagged.sg09).toBe(true);
  });

  it("exam history is capped to MAX_EXAM_HISTORY", () => {
    const s = Core.defaultState();
    s.exams = Array.from({ length: 50 }, (_, i) => ({ date: i, label: "E", pct: 0.5, correct: 10, total: 20, pass: false }));
    expect(Core.migrateState(s).state.exams.length).toBe(Core.MAX_EXAM_HISTORY);
  });

  it("preserves valid test dates and drops impossible ones", () => {
    const s = Core.defaultState();
    s.settings.testDate = "2026-10-14";
    expect(Core.migrateState(s).state.settings.testDate).toBe("2026-10-14");
    s.settings.testDate = "2026-02-31";
    expect(Core.migrateState(s).state.settings.testDate).toBe("");
  });

  it("treats imported user-controlled strings as untrusted state", () => {
    const s = Core.defaultState();
    s.exams = [{
      date: Date.now(), label: '<img src=x onerror=alert(1)>'.repeat(10), pct: 0.5,
      correct: 10, total: 20, pass: false,
    }];
    s.practical = { log: [{
      date: Date.now(), minutes: 30,
      conditions: ["dry", '<img src=x onerror=alert(1)>'],
      roadTypes: ["urban", '<svg onload=alert(1)>'],
      skills: {}, notes: '<b>private note</b>',
    }] };
    const migrated = Core.migrateState(s).state;
    expect(migrated.exams[0].label.length).toBeLessThanOrEqual(80);
    expect(migrated.practical.log[0].conditions).toEqual(["dry"]);
    expect(migrated.practical.log[0].roadTypes).toEqual(["urban"]);
    expect(migrated.practical.log[0].notes).toBe('<b>private note</b>');
  });
});

describe("dead coach state", () => {
  it("default state carries only the session snapshot", () => {
    expect(Object.keys(Core.defaultState().coach)).toEqual(["lastSnapshot"]);
  });
});
