import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  clampDate,
  diffDays,
  isoWeekday,
} from "./dateMath";

describe("dateMath", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("counts the days between two dates", () => {
    expect(diffDays("2026-11-19", "2026-11-25")).toBe(6);
    expect(diffDays("2026-11-25", "2026-11-19")).toBe(-6);
  });

  it("clamps the day to the end of a short month", () => {
    expect(clampDate(2026, 2, 31)).toBe("2026-02-28");
    expect(clampDate(2028, 2, 31)).toBe("2028-02-29");
    expect(clampDate(2026, 4, 31)).toBe("2026-04-30");
  });

  it("adds months from the anchor day, not chained", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-31", 2)).toBe("2026-03-31");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-19", 9)).toBe("2027-08-19");
  });

  it("knows the weekday (1 = Monday ... 7 = Sunday)", () => {
    expect(isoWeekday("2026-11-21")).toBe(6);
    expect(isoWeekday("2026-11-22")).toBe(7);
    expect(isoWeekday("2026-11-23")).toBe(1);
  });
});
