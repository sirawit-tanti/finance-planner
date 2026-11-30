import { toPlotNumber } from "../../lib/format/chart";
import { formatMonth } from "../../lib/format/date";
import type { Report } from "./schemas";

/** *Text fields are the server's strings (tooltips show them); the numbers only place points. */
export function buildMonthlyChart(rows: Report["monthly"]["rows"]) {
  return rows.map((r) => ({
    label: formatMonth(r.month),
    income: toPlotNumber(r.income),
    incomeText: r.income,
    spending: toPlotNumber(r.spending),
    spendingText: r.spending,
    net: toPlotNumber(r.net),
    netText: r.net,
  }));
}

export function buildCategoryChart(items: Report["categories"]["items"]) {
  return items.map((i) => ({
    name: i.name,
    amount: toPlotNumber(i.amount),
    amountText: i.amount,
  }));
}

export function buildProjectionChart(projection: Report["debt"]["projection"]) {
  return projection.map((p) => ({
    label: formatMonth(p.month),
    remaining: toPlotNumber(p.remaining_principal),
    remainingText: p.remaining_principal,
  }));
}

export function buildSavingsChart(monthly: Report["savings"]["monthly"]) {
  return monthly.map((m) => ({
    label: formatMonth(m.month),
    added: toPlotNumber(m.added),
    addedText: m.added,
    cumulative: toPlotNumber(m.cumulative),
    cumulativeText: m.cumulative,
  }));
}
