import { describe, expect, it } from "vitest";
import { fieldErrors } from "../auth/authSchemas";
import {
  addOneMonth,
  buildInstallmentBody,
  installmentFormSchema,
  type InstallmentFormValues,
} from "./schemas";

const valid: InstallmentFormValues = {
  name: " ผ่อนโทรศัพท์ ",
  note: "",
  category_id: "",
  interest_method: "flat",
  annual_rate_percent: "12",
  price: "30000",
  down_payment: "0",
  term_count: "12",
  frequency: "monthly",
  start_date: "2026-11-01",
  first_due_date: "2026-12-10",
  fee_amount: "0",
  fee_mode: "none",
  funding_type: "account",
  credit_card_id: "",
  account_id: "a1",
};

function errorsOf(
  over: Partial<InstallmentFormValues>,
): Record<string, string> {
  const result = installmentFormSchema.safeParse({ ...valid, ...over });

  return result.success ? {} : fieldErrors(result.error);
}

describe("installmentFormSchema", () => {
  it("accepts a valid flat plan", () => {
    expect(errorsOf({})).toEqual({});
  });

  it("a 0% plan needs no rate, any other plan does", () => {
    expect(
      errorsOf({ interest_method: "zero", annual_rate_percent: "" }),
    ).toEqual({});
    expect(
      errorsOf({ annual_rate_percent: "" }).annual_rate_percent,
    ).toBeDefined();
    expect(
      errorsOf({ annual_rate_percent: "12.1234567" }).annual_rate_percent,
    ).toBeDefined();
  });

  it("the down payment must be less than the price", () => {
    expect(errorsOf({ down_payment: "30000" }).down_payment).toBeDefined();
    expect(errorsOf({ down_payment: "29999.99" })).toEqual({});
  });

  it("checks the term count, the dates and the funding source", () => {
    expect(errorsOf({ term_count: "0" }).term_count).toBeDefined();
    expect(errorsOf({ term_count: "361" }).term_count).toBeDefined();
    expect(
      errorsOf({ first_due_date: "2026-10-31" }).first_due_date,
    ).toBeDefined();
    expect(
      errorsOf({ funding_type: "credit_card", credit_card_id: "" })
        .credit_card_id,
    ).toBeDefined();
    expect(errorsOf({ account_id: "" }).account_id).toBeDefined();
  });

  it("a fee needs a way of paying it", () => {
    expect(
      errorsOf({ fee_amount: "600", fee_mode: "none" }).fee_mode,
    ).toBeDefined();
    expect(errorsOf({ fee_amount: "600", fee_mode: "upfront" })).toEqual({});
  });
});

describe("buildInstallmentBody", () => {
  it("normalizes money, forces rate 0 for a 0% plan and clears the unused funding side", () => {
    const parsed = installmentFormSchema.parse({
      ...valid,
      interest_method: "zero",
      annual_rate_percent: "99",
      price: "24000.5",
      term_count: "10",
    });

    expect(buildInstallmentBody(parsed)).toMatchObject({
      name: "ผ่อนโทรศัพท์",
      interest_method: "zero",
      annual_rate_percent: "0",
      price: "24000.50",
      term_count: 10,
      fee_amount: "0.00",
      fee_mode: "none",
      funding_type: "account",
      account_id: "a1",
      credit_card_id: null,
      category_id: null,
      note: null,
    });
  });

  it('sends fee mode "none" when there is no fee even if another mode is chosen', () => {
    const body = buildInstallmentBody({ ...valid, fee_mode: "spread" });

    expect(body.fee_mode).toBe("none");
  });

  it("a card plan carries the card and no account", () => {
    const body = buildInstallmentBody({
      ...valid,
      funding_type: "credit_card",
      credit_card_id: "k1",
    });

    expect(body).toMatchObject({ credit_card_id: "k1", account_id: null });
  });
});

describe("addOneMonth", () => {
  it("keeps the day, clamps short months and crosses the year", () => {
    expect(addOneMonth("2026-11-19")).toBe("2026-12-19");
    expect(addOneMonth("2026-12-15")).toBe("2027-01-15");
    expect(addOneMonth("2026-01-31")).toBe("2026-02-28");
    expect(addOneMonth("2028-01-31")).toBe("2028-02-29");
  });
});
