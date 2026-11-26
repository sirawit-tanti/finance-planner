import { describe, expect, it } from "vitest";
import { moneyCmp, moneyDiff, moneyFloor0, moneySum } from "./exact";

describe("exact money arithmetic", () => {
  it("has none of the floating point errors", () => {
    expect(0.1 + 0.2).not.toBe(0.3); // the problem
    expect(moneySum(["0.1", "0.2"])).toBe("0.30");
    expect(moneyDiff("100.10", "0.30")).toBe("99.80");
  });

  it("sums an empty list to zero", () => {
    expect(moneySum([])).toBe("0.00");
  });

  it("compares exactly", () => {
    expect(moneyCmp("700.00", "700")).toBe(0);
    expect(moneyCmp("700.01", "700.00")).toBe(1);
    expect(moneyCmp("-1", "0")).toBe(-1);
  });

  it("floors a negative balance at zero", () => {
    expect(moneyFloor0("-5.00")).toBe("0.00");
    expect(moneyFloor0("12.5")).toBe("12.50");
  });

  it("treats garbage as zero instead of throwing", () => {
    expect(moneySum(["abc", "1.00"])).toBe("1.00");
  });
});
