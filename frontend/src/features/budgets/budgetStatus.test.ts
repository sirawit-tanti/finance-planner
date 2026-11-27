import { describe, expect, it } from "vitest";
import type { TxRow } from "../transactions/schemas";
import { buildBudgetStatus, type BudgetRow } from "./budgetStatus";

const budget = (over: Partial<BudgetRow> = {}): BudgetRow => ({
  id: "b1",
  categoryId: "food",
  month: null,
  amount: "3000.00",
  warnPercent: 80,
  ...over,
});
const tx = (over: Partial<TxRow>): TxRow => ({
  id: "x",
  type: "expense",
  txn_date: "2026-11-10",
  name: "n",
  amount: "100.00",
  category_id: "food",
  note: null,
  payment_method: "cash",
  account_id: "a1",
  credit_card_id: null,
  installment_plan_id: null,
  recurring_expense_id: null,
  income_source_id: null,
  ...over,
});
const one = (txs: TxRow[], b = budget()) =>
  buildBudgetStatus([b], txs, "2026-11")[0]!;

describe("buildBudgetStatus", () => {
  it("ok / warn / over with the percentage rounded half-up", () => {
    expect(one([tx({ amount: "600" })])).toMatchObject({
      spent: "600.00",
      remaining: "2400.00",
      percent: "20.00",
      level: "ok",
    });
    expect(one([tx({ amount: "2700" })])).toMatchObject({
      percent: "90.00",
      level: "warn",
    });
    expect(one([tx({ amount: "2400" })])).toMatchObject({
      percent: "80.00",
      level: "warn",
    });
    expect(one([tx({ amount: "3200" })])).toMatchObject({
      remaining: "-200.00",
      percent: "106.67",
      level: "over",
    });
  });

  it('spending exactly the budget is not "over"', () => {
    expect(one([tx({ amount: "3000" })])).toMatchObject({
      level: "warn",
      percent: "100.00",
    });
  });

  it("counts card purchases, subtracts refunds and ignores installment purchases and other months and categories", () => {
    const status = one([
      tx({ amount: "1000" }),
      tx({
        id: "2",
        type: "card_purchase",
        payment_method: "credit_card",
        account_id: null,
        credit_card_id: "k1",
        amount: "500",
      }),
      tx({
        id: "3",
        type: "card_refund",
        payment_method: "credit_card",
        account_id: null,
        credit_card_id: "k1",
        amount: "200",
      }),
      tx({ id: "4", amount: "9000", installment_plan_id: "p1" }),
      tx({ id: "5", amount: "9000", txn_date: "2026-10-31" }),
      tx({ id: "6", amount: "9000", category_id: "travel" }),
      tx({ id: "7", type: "income", amount: "9000" }),
    ]);

    expect(status.spent).toBe("1300.00");
  });

  it("a budget of the month replaces the default, whatever the order", () => {
    const def = budget({ id: "d", amount: "3000.00" });
    const specific = budget({ id: "s", month: "2026-11", amount: "1000.00" });

    expect(
      buildBudgetStatus([def, specific], [], "2026-11")[0]?.budget.id,
    ).toBe("s");
    expect(
      buildBudgetStatus([specific, def], [], "2026-11")[0]?.budget.id,
    ).toBe("s");
    expect(
      buildBudgetStatus([def, specific], [], "2026-12")[0]?.budget.id,
    ).toBe("d");
  });

  it("a zero budget has no percentage but anything spent is over", () => {
    expect(
      one([tx({ amount: "10" })], budget({ amount: "0.00" })),
    ).toMatchObject({ percent: null, level: "over" });
    expect(one([], budget({ amount: "0.00" }))).toMatchObject({
      percent: null,
      level: "ok",
    });
  });
});
