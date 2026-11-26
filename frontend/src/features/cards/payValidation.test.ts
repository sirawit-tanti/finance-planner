import { describe, expect, it } from "vitest";
import { fieldErrors } from "../auth/authSchemas";
import {
  buildPaymentPayload,
  payFormSchema,
  type PayValues,
} from "./payValidation";

const TODAY = "2026-11-19";
const valid: PayValues = {
  account_id: "a1",
  payment_date: "2026-11-19",
  amount: "700",
  note: "",
};

function errorsOf(
  over: Partial<PayValues>,
  outstanding = "700.00",
): Record<string, string> {
  const result = payFormSchema(outstanding, TODAY).safeParse({
    ...valid,
    ...over,
  });

  return result.success ? {} : fieldErrors(result.error);
}

describe("payFormSchema", () => {
  it("accepts paying exactly what is owed or less", () => {
    expect(errorsOf({})).toEqual({});
    expect(errorsOf({ amount: "300.5" })).toEqual({});
  });

  it("rejects one satang over the balance, with the balance in the message", () => {
    expect(errorsOf({ amount: "700.01" }).amount).toContain("฿700.00");
  });

  it("rejects zero, extra decimals, a missing account and a future date", () => {
    expect(errorsOf({ amount: "0" }).amount).toBeDefined();
    expect(errorsOf({ amount: "10.001" }).amount).toBeDefined();
    expect(errorsOf({ account_id: "" }).account_id).toBeDefined();
    expect(errorsOf({ payment_date: "2026-11-20" }).payment_date).toBe(
      "วันที่ต้องไม่เป็นอนาคต",
    );
  });
});

describe("buildPaymentPayload", () => {
  it("normalizes the amount and turns an empty note into null", () => {
    expect(
      buildPaymentPayload("s1", { ...valid, amount: "300.5", note: "  " }),
    ).toEqual({
      statement_id: "s1",
      account_id: "a1",
      payment_date: "2026-11-19",
      amount: "300.50",
      note: null,
    });
  });
});
