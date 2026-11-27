import { describe, expect, it } from "vitest";
import { fieldErrors } from "../auth/authSchemas";
import {
  expenseBody,
  expenseFormSchema,
  incomeBody,
  incomeFormSchema,
  plannedBody,
  plannedFormSchema,
  type ExpenseFormValues,
  type IncomeFormValues,
} from "./forms";

const income: IncomeFormValues = {
  name: " เงินเดือน ",
  amount: "32000",
  frequency: "monthly",
  day: "25",
  weekday: "",
  start_date: "2026-01-01",
  end_date: "",
  shift_rule: "none",
  account_id: "a1",
  is_active: true,
};
const expense: ExpenseFormValues = {
  name: "ค่าไฟ",
  amount: "1500",
  category_id: "c1",
  frequency: "monthly",
  day: "5",
  weekday: "",
  start_date: "2026-01-01",
  end_date: "",
  shift_rule: "none",
  payment_method: "transfer",
  account_id: "a1",
  credit_card_id: "",
  is_variable: true,
  note: "",
  is_active: true,
};

function incomeErrors(over: Partial<IncomeFormValues>): Record<string, string> {
  const r = incomeFormSchema.safeParse({ ...income, ...over });

  return r.success ? {} : fieldErrors(r.error);
}
function expenseErrors(
  over: Partial<ExpenseFormValues>,
): Record<string, string> {
  const r = expenseFormSchema.safeParse({ ...expense, ...over });

  return r.success ? {} : fieldErrors(r.error);
}

describe("income form", () => {
  it("accepts a valid monthly rule and builds the request body", () => {
    expect(incomeErrors({})).toEqual({});
    expect(incomeBody(income)).toEqual({
      name: "เงินเดือน",
      amount: "32000.00",
      frequency: "monthly",
      pay_day: 25,
      weekday: null,
      start_date: "2026-01-01",
      end_date: null,
      shift_rule: "none",
      account_id: "a1",
      is_active: true,
    });
  });

  it("a monthly rule needs a day 1-31, a weekly rule needs a weekday", () => {
    expect(incomeErrors({ day: "" }).day).toBeDefined();
    expect(incomeErrors({ day: "32" }).day).toBeDefined();
    expect(
      incomeErrors({ frequency: "weekly", weekday: "" }).weekday,
    ).toBeDefined();
    expect(
      incomeErrors({ frequency: "weekly", weekday: "5", day: "" }),
    ).toEqual({});
    expect(
      incomeBody({ ...income, frequency: "weekly", weekday: "5", day: "" }),
    ).toMatchObject({ pay_day: null, weekday: 5 });
  });

  it("checks the dates and the amount", () => {
    expect(incomeErrors({ end_date: "2025-12-31" }).end_date).toBeDefined();
    expect(incomeErrors({ start_date: "2026-02-30" }).start_date).toBeDefined();
    expect(incomeErrors({ amount: "0" }).amount).toBeDefined();
    expect(incomeErrors({ name: " " }).name).toBeDefined();
    expect(incomeErrors({ account_id: "" }).account_id).toBeDefined();
  });
});

describe("expense form", () => {
  it("a card-paid rule needs a card and carries no account", () => {
    expect(
      expenseErrors({ payment_method: "credit_card", credit_card_id: "" })
        .credit_card_id,
    ).toBeDefined();
    expect(
      expenseBody({
        ...expense,
        payment_method: "credit_card",
        credit_card_id: "k1",
      }),
    ).toMatchObject({ credit_card_id: "k1", account_id: null });
  });

  it("any other method needs an account and carries no card", () => {
    expect(expenseErrors({ account_id: "" }).account_id).toBeDefined();
    expect(expenseBody({ ...expense, credit_card_id: "k1" })).toMatchObject({
      account_id: "a1",
      credit_card_id: null,
      due_day: 5,
      is_variable: true,
      note: null,
    });
  });

  it("needs a category", () => {
    expect(expenseErrors({ category_id: "" }).category_id).toBeDefined();
  });
});

describe("planned form", () => {
  it("validates and builds the body with the status", () => {
    const values = {
      name: "โบนัส",
      amount: "20000",
      planned_date: "2026-12-31",
      category_id: "",
      account_id: "a1",
    };

    expect(plannedFormSchema.safeParse(values).success).toBe(true);
    expect(plannedBody("income", values)).toEqual({
      kind: "income",
      name: "โบนัส",
      amount: "20000.00",
      planned_date: "2026-12-31",
      category_id: null,
      account_id: "a1",
      status: "planned",
    });
    expect(plannedBody("income", values, "done").status).toBe("done");
    expect(
      plannedFormSchema.safeParse({ ...values, account_id: "" }).success,
    ).toBe(false);
  });
});
