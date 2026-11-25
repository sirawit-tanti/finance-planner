import { describe, expect, it } from "vitest";
import { resolveView, validateCustom, visibleMonths } from "./forecastViews";

describe("resolveView", () => {
  it("maps each preset to a request", () => {
    expect(resolveView("current", null)).toEqual({
      months: 1,
      from: undefined,
      pick: "all",
    });
    expect(resolveView("next", null)).toEqual({
      months: 2,
      from: undefined,
      pick: "next",
    });
    expect(resolveView("3", null).months).toBe(3);
    expect(resolveView("24", null).months).toBe(24);
  });

  it("uses the custom range when there is one, and 12 months otherwise", () => {
    expect(resolveView("custom", { from: "2027-01-01", months: 6 })).toEqual({
      months: 6,
      from: "2027-01-01",
      pick: "all",
    });
    expect(resolveView("custom", null).months).toBe(12);
  });
});

describe("visibleMonths", () => {
  it('"next" keeps only the second month', () => {
    expect(visibleMonths(["a", "b", "c"], "next")).toEqual(["b"]);
    expect(visibleMonths(["a"], "next")).toEqual([]);
    expect(visibleMonths(["a", "b"], "all")).toEqual(["a", "b"]);
  });
});

describe("validateCustom", () => {
  it("accepts a real date and 1-36 months", () => {
    expect(validateCustom("2027-01-15", "6")).toEqual({
      ok: true,
      value: { from: "2027-01-15", months: 6 },
    });
    expect(validateCustom("2027-01-15", "36").ok).toBe(true);
  });

  it("reports each problem on its own field", () => {
    const bad = validateCustom("2027-02-30", "0");
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.from).toBeDefined();
      expect(bad.errors.months).toBeDefined();
    }
    expect(validateCustom("2027-01-15", "37").ok).toBe(false);
    expect(validateCustom("2027-01-15", "x").ok).toBe(false);
    expect(validateCustom("", "6").ok).toBe(false);
  });
});
