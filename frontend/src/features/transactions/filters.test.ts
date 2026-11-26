import { describe, expect, it } from "vitest";
import { filterTransactions, hasFilters, NO_FILTERS } from "./filters";
import type { TxRow } from "./schemas";

function tx(over: Partial<TxRow>): TxRow {
  return {
    id: "x",
    type: "expense",
    txn_date: "2026-11-10",
    name: "n",
    amount: "1.00",
    category_id: null,
    note: null,
    payment_method: "cash",
    account_id: "a1",
    credit_card_id: null,
    installment_plan_id: null,
    recurring_expense_id: null,
    income_source_id: null,
    ...over,
  };
}

const rows = [
  tx({ id: "1", name: "ข้าว", txn_date: "2026-11-10", category_id: "food" }),
  tx({
    id: "2",
    name: "แท็กซี่",
    txn_date: "2026-10-30",
    category_id: "travel",
    payment_method: "transfer",
  }),
  tx({
    id: "3",
    name: "เงินเดือน",
    type: "income",
    txn_date: "2026-11-25",
    payment_method: "transfer",
  }),
  tx({
    id: "4",
    name: "ช้อป",
    type: "card_purchase",
    txn_date: "2026-11-10",
    payment_method: "credit_card",
  }),
];

describe("filterTransactions", () => {
  it("without filters returns everything, newest first, same day by name", () => {
    expect(filterTransactions(rows, NO_FILTERS).map((r) => r.id)).toEqual([
      "3",
      "1",
      "4",
      "2",
    ]);
  });

  it("filters by month", () => {
    expect(
      filterTransactions(rows, { ...NO_FILTERS, month: "2026-10" }).map(
        (r) => r.id,
      ),
    ).toEqual(["2"]);
  });

  it("filters by category, method and type, and combines them", () => {
    expect(
      filterTransactions(rows, { ...NO_FILTERS, categoryId: "food" }).map(
        (r) => r.id,
      ),
    ).toEqual(["1"]);
    expect(
      filterTransactions(rows, { ...NO_FILTERS, method: "transfer" }).map(
        (r) => r.id,
      ),
    ).toEqual(["3", "2"]);
    expect(
      filterTransactions(rows, { ...NO_FILTERS, type: "income" }).map(
        (r) => r.id,
      ),
    ).toEqual(["3"]);
    expect(
      filterTransactions(rows, {
        month: "2026-11",
        categoryId: "",
        method: "transfer",
        type: "",
      }).map((r) => r.id),
    ).toEqual(["3"]);
  });

  it("does not change the list it is given", () => {
    const copy = [...rows];
    filterTransactions(rows, NO_FILTERS);

    expect(rows).toEqual(copy);
  });

  it("knows when a filter is active", () => {
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ ...NO_FILTERS, month: "2026-11" })).toBe(true);
  });
});
