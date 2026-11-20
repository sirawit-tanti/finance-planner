import { describe, expect, it } from "vitest";
import { formatMoney, formatNumber, moneySign } from "./money";

describe("formatNumber", () => {
  it("groups thousands and always shows two decimals", () => {
    expect(formatNumber("0")).toBe("0.00");
    expect(formatNumber("1234.5")).toBe("1,234.50");
    expect(formatNumber("32000.00")).toBe("32,000.00");
    expect(formatNumber("1234567.891")).toBe("1,234,567.89");
  });

  it("rounds half-up like the server", () => {
    expect(formatNumber("0.005")).toBe("0.01");
    expect(formatNumber("2665.4637")).toBe("2,665.46");
  });

  it('keeps the sign and never shows "-0.00"', () => {
    expect(formatNumber("-2300")).toBe("-2,300.00");
    expect(formatNumber("-0.001")).toBe("0.00");
  });

  it("shows a dash for anything that is not a number", () => {
    expect(formatNumber("abc")).toBe("—");
    expect(formatNumber("")).toBe("—");
  });
});

describe("formatMoney", () => {
  it("adds the baht sign after the minus", () => {
    expect(formatMoney("32000")).toBe("฿32,000.00");
    expect(formatMoney("-700")).toBe("-฿700.00");
    expect(formatMoney("x")).toBe("—");
  });
});

describe("moneySign", () => {
  it("judges the value as displayed", () => {
    expect(moneySign("10.00")).toBe("positive");
    expect(moneySign("-10.00")).toBe("negative");
    expect(moneySign("0.00")).toBe("zero");
    expect(moneySign("-0.001")).toBe("zero");
    expect(moneySign("nope")).toBe("invalid");
  });
});
