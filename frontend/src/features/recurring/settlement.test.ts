import { describe, expect, it } from "vitest";
import type { MirrorRecord } from "../../lib/sync/types";
import {
  overridesByRule,
  parseExpenseRule,
  settledByRule,
  type ExpenseRule,
  type IncomeRule,
} from "./rows";
import {
  expenseSettlementPayload,
  incomeSettlementPayload,
} from "./settlement";

const income: IncomeRule = {
  id: "inc1",
  name: "เงินเดือน",
  amount: "32000.00",
  frequency: "monthly",
  dayOfMonth: 25,
  weekday: null,
  startDate: "2026-01-01",
  endDate: null,
  shiftRule: "none",
  accountId: "a1",
  isActive: true,
};
const expense: ExpenseRule = {
  id: "ex1",
  name: "ค่าไฟ",
  amount: "1500.00",
  frequency: "monthly",
  dayOfMonth: 5,
  weekday: null,
  startDate: "2026-01-01",
  endDate: null,
  shiftRule: "none",
  accountId: "a1",
  isActive: true,
  categoryId: "c1",
  paymentMethod: "auto_debit",
  cardId: null,
  isVariable: true,
  note: null,
};

const rec = (id: string, data: Record<string, unknown>): MirrorRecord => ({
  entity: "x",
  id,
  version: 1,
  deleted: false,
  dirty: false,
  data: { id, ...data },
});

describe("settlement payloads", () => {
  it("an income occurrence links the source and the original occurrence date", () => {
    expect(
      incomeSettlementPayload(income, "2026-11-25", "2026-11-19", "32000"),
    ).toEqual({
      type: "income",
      txn_date: "2026-11-19",
      name: "เงินเดือน",
      amount: "32000.00",
      category_id: null,
      note: null,
      payment_method: "transfer",
      account_id: "a1",
      credit_card_id: null,
      income_source_id: "inc1",
      occurrence_date: "2026-11-25",
    });
  });

  it("a bill paid by auto-debit is a transfer expense from the account", () => {
    expect(
      expenseSettlementPayload(expense, "2026-11-05", "2026-11-19", "1632.5"),
    ).toMatchObject({
      type: "expense",
      payment_method: "transfer",
      account_id: "a1",
      credit_card_id: null,
      amount: "1632.50",
      recurring_expense_id: "ex1",
      occurrence_date: "2026-11-05",
      category_id: "c1",
    });
  });

  it("a card-paid bill is a card purchase with no account", () => {
    expect(
      expenseSettlementPayload(
        {
          ...expense,
          paymentMethod: "credit_card",
          accountId: null,
          cardId: "k1",
        },
        "2026-11-05",
        "2026-11-19",
        "100",
      ),
    ).toMatchObject({
      type: "card_purchase",
      payment_method: "credit_card",
      account_id: null,
      credit_card_id: "k1",
    });
  });

  it("cash stays cash", () => {
    expect(
      expenseSettlementPayload(
        { ...expense, paymentMethod: "cash" },
        "2026-11-05",
        "2026-11-19",
        "100",
      ),
    ).toMatchObject({ payment_method: "cash" });
  });
});

describe("rows", () => {
  it("finds the occurrences already recorded, per rule", () => {
    const map = settledByRule(
      [
        rec("t1", {
          recurring_expense_id: "ex1",
          occurrence_date: "2026-11-05",
        }),
        rec("t2", {
          recurring_expense_id: "ex1",
          occurrence_date: "2026-10-05",
        }),
        rec("t3", { recurring_expense_id: null, occurrence_date: null }),
      ],
      "recurring_expense_id",
    );

    expect([...(map.get("ex1") ?? [])].sort()).toEqual([
      "2026-10-05",
      "2026-11-05",
    ]);
    expect(map.size).toBe(1);
  });

  it("groups overrides by rule and date, and keeps only the asked source type", () => {
    const map = overridesByRule(
      [
        rec("o1", {
          source_type: "expense",
          source_id: "ex1",
          occurrence_date: "2026-12-05",
          override_amount: "1800.00",
          is_skipped: false,
        }),
        rec("o2", {
          source_type: "income",
          source_id: "inc1",
          occurrence_date: "2026-12-25",
          override_amount: null,
          is_skipped: true,
        }),
      ],
      "expense",
    );

    expect(map.get("ex1")?.get("2026-12-05")).toEqual({
      id: "o1",
      amount: "1800.00",
      skipped: false,
    });
    expect(map.has("inc1")).toBe(false);
  });

  it("reads an expense rule from the mirror and skips a broken row", () => {
    expect(
      parseExpenseRule(
        rec("ex1", {
          name: "ค่าไฟ",
          amount: "1500.00",
          frequency: "monthly",
          due_day: 5,
          start_date: "2026-01-01",
          category_id: "c1",
          payment_method: "transfer",
          account_id: "a1",
          is_variable: true,
        }),
      ),
    ).toMatchObject({
      dayOfMonth: 5,
      isVariable: true,
      categoryId: "c1",
      cardId: null,
    });
    expect(parseExpenseRule(rec("x", {}))).toBeNull();
  });
});
