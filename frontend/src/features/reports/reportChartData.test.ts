import { describe, expect, it } from "vitest";
import { reportFixture } from "../../test/reportFixture";
import {
  buildCategoryChart,
  buildMonthlyChart,
  buildProjectionChart,
  buildSavingsChart,
} from "./reportChartData";
import { reportSchema } from "./schemas";

const report = reportSchema.parse(reportFixture());

describe("report chart data", () => {
  it("monthly rows keep the original strings beside the plotted numbers", () => {
    expect(buildMonthlyChart(report.monthly.rows)[1]).toMatchObject({
      label: "พ.ย. 2569",
      income: 32000,
      incomeText: "32000.00",
      spending: 1400,
      net: 30600,
    });
  });

  it("categories, projection and savings", () => {
    expect(buildCategoryChart(report.categories.items)[0]).toEqual({
      name: "อาหาร",
      amount: 1100,
      amountText: "1100.00",
    });
    expect(buildProjectionChart(report.debt.projection)[1]).toMatchObject({
      remaining: 27500,
      remainingText: "27500.00",
    });
    expect(buildSavingsChart(report.savings.monthly)[1]).toMatchObject({
      cumulative: 20000,
      added: 5000,
    });
  });
});
