import { toPlotNumber } from "../../lib/format/chart";
import { formatMonth } from "../../lib/format/date";
import type { ForecastMonth } from "./schemas";

/** *Text fields hold the server's original strings (tooltips show those); the numbers are for drawing only. */
export interface ChartRow {
  key: string;
  label: string;
  cashIn: number;
  cashInText: string;
  cashOut: number;
  cashOutText: string;
  closing: number;
  closingText: string;
  min: number;
  minText: string;
  principal: number;
  principalText: string;
  interest: number;
  interestText: string;
  fees: number;
  feesText: string;
}

export function buildChartRows(months: ForecastMonth[]): ChartRow[] {
  return months.map((m) => ({
    key: m.key,
    label: formatMonth(m.key),
    cashIn: toPlotNumber(m.total_in),
    cashInText: m.total_in,
    cashOut: toPlotNumber(m.total_out),
    cashOutText: m.total_out,
    closing: toPlotNumber(m.closing_cash),
    closingText: m.closing_cash,
    min: toPlotNumber(m.min_balance),
    minText: m.min_balance,
    principal: toPlotNumber(m.installment_principal),
    principalText: m.installment_principal,
    interest: toPlotNumber(m.installment_interest),
    interestText: m.installment_interest,
    fees: toPlotNumber(m.installment_fees),
    feesText: m.installment_fees,
  }));
}
