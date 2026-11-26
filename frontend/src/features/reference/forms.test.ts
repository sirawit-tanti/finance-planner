import { describe, expect, it } from "vitest";
import {
  accountBody,
  accountFormSchema,
  billBody,
  billFormSchema,
  cardBody,
  cardFormSchema,
} from "./forms";

describe("account form", () => {
  const valid = {
    name: " ออมทรัพย์ ",
    type: "savings",
    opening_balance: "5000.5",
    opening_date: "2026-11-01",
  };

  it("accepts valid data and builds a normalized body", () => {
    const parsed = accountFormSchema.safeParse(valid);

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(accountBody(parsed.data)).toEqual({
        name: "ออมทรัพย์",
        type: "savings",
        opening_balance: "5000.50",
        opening_date: "2026-11-01",
      });
    }
  });

  it("rejects a negative balance and an impossible date", () => {
    expect(
      accountFormSchema.safeParse({ ...valid, opening_balance: "-1" }).success,
    ).toBe(false);
    expect(
      accountFormSchema.safeParse({ ...valid, opening_date: "2026-02-30" })
        .success,
    ).toBe(false);
  });
});

describe("card form", () => {
  const valid = {
    name: "บัตร A",
    bank: "KBank",
    credit_limit: "50000",
    statement_day: "5",
    due_day: "25",
    pay_account_id: "",
    opening_balance: "0",
  };

  it("builds numbers for the days and omits an empty pay account", () => {
    const parsed = cardFormSchema.safeParse(valid);

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const body = cardBody(parsed.data);
      expect(body).toMatchObject({
        statement_day: 5,
        due_day: 25,
        credit_limit: "50000.00",
      });
      expect(body).not.toHaveProperty("pay_account_id");
    }
  });

  it("rejects a day outside 1-31", () => {
    expect(
      cardFormSchema.safeParse({ ...valid, statement_day: "32" }).success,
    ).toBe(false);
    expect(cardFormSchema.safeParse({ ...valid, due_day: "0" }).success).toBe(
      false,
    );
  });
});

describe("bill form", () => {
  it("normalizes the three figures", () => {
    const parsed = billFormSchema.safeParse({
      interest_charged: "50.5",
      fees_charged: "0",
      min_payment: "300",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(billBody(parsed.data)).toEqual({
        interest_charged: "50.50",
        fees_charged: "0.00",
        min_payment: "300.00",
      });
    }
  });
});
