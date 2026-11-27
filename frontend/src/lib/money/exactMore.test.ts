import { describe, expect, it } from "vitest";
import { moneyCeilDiv, moneyPercent } from "./exact";

describe("moneyPercent", () => {
  it("rounds half-up to two decimals", () => {
    expect(moneyPercent("3200", "3000")).toBe("106.67");
    expect(moneyPercent("15000", "60000")).toBe("25.00");
    expect(moneyPercent("10000", "30000")).toBe("33.33");
  });

  it("is null when the total is zero", () => {
    expect(moneyPercent("1", "0")).toBeNull();
  });
});

describe("moneyCeilDiv", () => {
  it("rounds up to whole months", () => {
    expect(moneyCeilDiv("45000", "5000")).toBe(9);
    expect(moneyCeilDiv("10000", "3000")).toBe(4);
  });

  it("is 0 when nothing is missing and null when there is no monthly amount", () => {
    expect(moneyCeilDiv("0", "3000")).toBe(0);
    expect(moneyCeilDiv("-5", "3000")).toBe(0);
    expect(moneyCeilDiv("10000", "0")).toBeNull();
  });
});
