import { describe, expect, it } from "vitest";
import {
  isMoneyInput,
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "./moneyInput";

describe("money input", () => {
  it("accepts at most two decimals and no sign", () => {
    expect(isMoneyInput("0")).toBe(true);
    expect(isMoneyInput("120.5")).toBe(true);
    expect(isMoneyInput("120.505")).toBe(false);
    expect(isMoneyInput("-5")).toBe(false);
    expect(isMoneyInput("1,000")).toBe(false);
    expect(isMoneyInput("")).toBe(false);
  });

  it('"positive" excludes every kind of zero', () => {
    expect(isPositiveMoneyInput("0")).toBe(false);
    expect(isPositiveMoneyInput("0.00")).toBe(false);
    expect(isPositiveMoneyInput("0.01")).toBe(true);
  });

  it("normalizes to two decimals", () => {
    expect(normalizeMoneyInput("120.5")).toBe("120.50");
    expect(normalizeMoneyInput("100")).toBe("100.00");
    expect(normalizeMoneyInput("007")).toBe("7.00");
    expect(normalizeMoneyInput("0")).toBe("0.00");
    expect(normalizeMoneyInput(" 85.5 ")).toBe("85.50");
  });
});
