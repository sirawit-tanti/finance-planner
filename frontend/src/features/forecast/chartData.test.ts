import { describe, expect, it } from "vitest";
import { forecastFixture } from "../../test/fixtures";
import { buildChartRows } from "./chartData";
import { forecastSchema } from "./schemas";

describe("buildChartRows", () => {
  const rows = buildChartRows(forecastSchema.parse(forecastFixture()).months);

  it("makes one row per month with a Thai label", () => {
    expect(rows.map((r) => r.label)).toEqual([
      "พ.ย. 2569",
      "ธ.ค. 2569",
      "ม.ค. 2570",
    ]);
  });

  it("keeps the original strings next to the numbers used for drawing", () => {
    expect(rows[0]).toMatchObject({
      cashIn: 32000,
      cashInText: "32000.00",
      closing: 29300,
      closingText: "29300.00",
      min: 2300,
      minText: "2300.00",
    });
    expect(rows[1]).toMatchObject({
      principal: 2500,
      interest: 300,
      fees: 0,
      interestText: "300.00",
    });
  });
});
