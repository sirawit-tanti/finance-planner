import {
  moneyCmp,
  moneyDiff,
  moneyPercent,
  moneySum,
} from "../../lib/money/exact";
import type { MirrorRecord } from "../../lib/sync/types";
import { int, str } from "../reference/refs";
import type { TxRow } from "../transactions/schemas";

export interface BudgetRow {
  id: string;
  categoryId: string;
  /** "YYYY-MM" for a budget of one month, null = the default for every month */
  month: string | null;
  amount: string;
  warnPercent: number;
}

export type BudgetLevel = "ok" | "warn" | "over";

export interface BudgetStatusItem {
  budget: BudgetRow;
  spent: string;
  remaining: string;
  percent: string | null;
  level: BudgetLevel;
}

export function parseBudget(r: MirrorRecord): BudgetRow | null {
  const categoryId = str(r.data, "category_id");
  const amount = str(r.data, "amount");
  if (categoryId === null || amount === null) return null;
  const month = str(r.data, "month");

  return {
    id: r.id,
    categoryId,
    month: month === null ? null : month.slice(0, 7),
    amount,
    warnPercent: int(r.data, "warn_percent") ?? 80,
  };
}

/**
 * Budget against real spending for one calendar month. Same rules as the server's /budgets/status:
 * a budget of that month replaces the default; spending = expenses + card purchases - card refunds,
 * and the full-price record of an installment purchase is not counted.
 */
export function buildBudgetStatus(
  budgets: BudgetRow[],
  transactions: TxRow[],
  month: string,
): BudgetStatusItem[] {
  const chosen = new Map<string, BudgetRow>();
  for (const b of budgets) {
    if (b.month === null) {
      if (!chosen.has(b.categoryId)) chosen.set(b.categoryId, b);
    } else if (b.month === month) {
      chosen.set(b.categoryId, b);
    }
  }

  return [...chosen.values()].map((budget): BudgetStatusItem => {
    const own = transactions.filter(
      (t) =>
        t.category_id === budget.categoryId &&
        t.installment_plan_id === null &&
        t.txn_date.startsWith(month),
    );
    const spent = moneyDiff(
      moneySum(
        own
          .filter((t) => t.type === "expense" || t.type === "card_purchase")
          .map((t) => t.amount),
      ),
      moneySum(
        own.filter((t) => t.type === "card_refund").map((t) => t.amount),
      ),
    );
    const percent = moneyPercent(spent, budget.amount);
    const level: BudgetLevel =
      moneyCmp(spent, budget.amount) > 0
        ? "over"
        : percent !== null && moneyCmp(percent, String(budget.warnPercent)) >= 0
          ? "warn"
          : "ok";

    return {
      budget,
      spent,
      remaining: moneyDiff(budget.amount, spent),
      percent,
      level,
    };
  });
}
