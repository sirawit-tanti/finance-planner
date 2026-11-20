import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDate, formatMonth, todayBangkok } from "./date";

describe("formatDate", () => {
  it("shows Buddhist Era by default and Gregorian on request", () => {
    expect(formatDate("2026-11-19")).toBe("19 พ.ย. 2569");
    expect(formatDate("2026-11-19", "CE")).toBe("19 พ.ย. 2026");
    expect(formatDate("2026-11-05")).toBe("5 พ.ย. 2569");
  });

  it("rejects impossible or malformed dates", () => {
    expect(formatDate("2026-02-30")).toBe("—");
    expect(formatDate("2026-13-01")).toBe("—");
    expect(formatDate("19/11/2026")).toBe("—");
  });

  it("accepts a real leap day only in a leap year", () => {
    expect(formatDate("2028-02-29")).toBe("29 ก.พ. 2571");
    expect(formatDate("2027-02-29")).toBe("—");
  });
});

describe("formatMonth", () => {
  it("formats a month key", () => {
    expect(formatMonth("2026-11")).toBe("พ.ย. 2569");
    expect(formatMonth("2026-12", "CE")).toBe("ธ.ค. 2026");
    expect(formatMonth("2026-13")).toBe("—");
  });
});

describe("todayBangkok", () => {
  afterEach(() => vi.useRealTimers());

  it("is already the next day in Thailand late in the evening UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T18:00:00Z")); // 01:00 on the 20th in Bangkok

    expect(todayBangkok()).toBe("2026-11-20");
  });
});
