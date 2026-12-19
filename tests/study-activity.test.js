/* Study activity chart data: honest, bounded, local-day answer history. */
import { describe, it, expect } from "vitest";
import Core from "../js/core.js";

describe("Core.studyActivity", () => {
  it("reports an honest empty window for a learner with no history", () => {
    const a = Core.studyActivity({}, "2026-11-28");
    expect(a.windowDays).toBe(28);
    expect(a.days).toHaveLength(28);
    expect(a.days[0].date).toBe(Core.localDayBefore("2026-11-28", 27));
    expect(a.days[27].date).toBe("2026-11-28");
    expect(a.total).toBe(0);
    expect(a.activeDays).toBe(0);
    expect(a.best).toBeNull();
    expect(a.max).toBe(0);
    expect(a.days.every((d) => d.count === 0)).toBe(true);
  });

  it("places real counts on local days and ignores out-of-window data", () => {
    const today = "2026-11-28";
    const yesterday = Core.localDayBefore(today, 1);
    const oldest = Core.localDayBefore(today, 27);
    const outside = Core.localDayBefore(today, 28);
    const daily = { [oldest]: 4, [yesterday]: 9, [today]: 3, [outside]: 999 };
    const a = Core.studyActivity(daily, today);
    expect(a.days[0]).toEqual({ date: oldest, count: 4 });
    expect(a.days[26]).toEqual({ date: yesterday, count: 9 });
    expect(a.days[27]).toEqual({ date: today, count: 3 });
    expect(a.total).toBe(16);
    expect(a.activeDays).toBe(3);
    expect(a.best).toEqual({ date: yesterday, count: 9 });
    expect(a.max).toBe(9);
    expect(a.days.some((d) => d.date === outside)).toBe(false);
  });

  it("crosses month and year boundaries without inventing or dropping days", () => {
    const today = "2027-01-02";
    const daily = { "2026-12-31": 5, "2027-01-01": 6, "2027-01-02": 7 };
    const a = Core.studyActivity(daily, today, { days: 7 });
    expect(a.windowDays).toBe(7);
    expect(a.days.map((d) => d.date)).toEqual([
      "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30",
      "2026-12-31", "2027-01-01", "2027-01-02",
    ]);
    expect(a.total).toBe(18);
    expect(a.best).toEqual({ date: "2027-01-02", count: 7 });
  });

  it("clamps malformed counts and window sizes instead of showing NaN", () => {
    const daily = { "2026-11-28": "7", "2026-11-27": -5, "2026-11-26": 1e9, "2026-11-25": "oops" };
    const a = Core.studyActivity(daily, "2026-11-28", { days: 999 });
    expect(a.windowDays).toBe(35);
    expect(a.days).toHaveLength(35);
    expect(a.days.find((d) => d.date === "2026-11-28").count).toBe(7);
    expect(a.days.find((d) => d.date === "2026-11-27").count).toBe(0);
    expect(a.days.find((d) => d.date === "2026-11-26").count).toBe(1000000);
    expect(a.days.find((d) => d.date === "2026-11-25").count).toBe(0);
    expect(Number.isFinite(a.total)).toBe(true);
  });

  it("falls back to the local today when the supplied day is invalid", () => {
    const localToday = Core.localDay(new Date());
    const a = Core.studyActivity({ [localToday]: 2 }, "not-a-date", { days: 7 });
    expect(a.days[6].date).toBe(localToday);
    expect(a.days[6].count).toBe(2);
  });

  it("does not mutate the saved history", () => {
    const daily = { "2026-11-28": 5 };
    const snapshot = JSON.stringify(daily);
    Core.studyActivity(daily, "2026-11-28");
    expect(JSON.stringify(daily)).toBe(snapshot);
  });
});
