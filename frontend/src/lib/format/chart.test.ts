import { describe, expect, it } from "vitest";
import { compactAxis, toPlotNumber } from "./chart";

describe("toPlotNumber", () => {
  it("parses money strings and never returns NaN", () => {
    expect(toPlotNumber("29300.00")).toBe(29300);
    expect(toPlotNumber("-700.50")).toBe(-700.5);
    expect(toPlotNumber("abc")).toBe(0);
  });
});

describe("compactAxis", () => {
  it("shortens thousands and millions", () => {
    expect(compactAxis(0)).toBe("0");
    expect(compactAxis(950)).toBe("950");
    expect(compactAxis(2000)).toBe("2k");
    expect(compactAxis(12500)).toBe("12.5k");
    expect(compactAxis(-3000)).toBe("-3k");
    expect(compactAxis(1500000)).toBe("1.5M");
  });
});
