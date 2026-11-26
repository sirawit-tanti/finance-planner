import { describe, expect, it } from "vitest";
import { fieldErrors } from "../auth/authSchemas";
import { parseTxRow, txFormSchema, type TxFormValues } from "./schemas";

const TODAY = "2026-11-19";

const valid: TxFormValues = {
  type: "expense",
  txn_date: "2026-11-10",
  name: "ข้าว",
  amount: "120.50",
  category_id: "",
  payment_method: "cash",
  account_id: "a1",
  credit_card_id: "",
  note: "",
};

function errorsOf(over: Partial<TxFormValues>): Record<string, string> {
  const result = txFormSchema(TODAY).safeParse({ ...valid, ...over });

  return result.success ? {} : fieldErrors(result.error);
}

describe("txFormSchema", () => {
  it("accepts a valid expense", () => {
    expect(txFormSchema(TODAY).safeParse(valid).success).toBe(true);
  });

  it("rejects a future date, a bad date and an old date", () => {
    expect(errorsOf({ txn_date: "2026-11-20" }).txn_date).toBe(
      "วันที่ต้องไม่เป็นอนาคต",
    );
    expect(errorsOf({ txn_date: "2026-02-30" }).txn_date).toBe(
      "กรุณาเลือกวันที่ที่ถูกต้อง",
    );
    expect(errorsOf({ txn_date: "1999-12-31" }).txn_date).toBeDefined();
  });

  it("accepts today", () => {
    expect(errorsOf({ txn_date: TODAY })).toEqual({});
  });

  it("rejects a zero amount, a third decimal and an empty name", () => {
    expect(errorsOf({ amount: "0" }).amount).toBeDefined();
    expect(errorsOf({ amount: "10.001" }).amount).toBeDefined();
    expect(errorsOf({ name: "  " }).name).toBe("กรุณากรอกชื่อรายการ");
  });

  it("a cash transaction needs an account and a method", () => {
    expect(errorsOf({ account_id: "" }).account_id).toBeDefined();
    expect(
      errorsOf({ payment_method: "credit_card" }).payment_method,
    ).toBeDefined();
  });

  it("a card transaction needs a card but no account", () => {
    expect(
      errorsOf({ type: "card_purchase", account_id: "", credit_card_id: "" })
        .credit_card_id,
    ).toBeDefined();
    expect(
      errorsOf({
        type: "card_purchase",
        account_id: "",
        credit_card_id: "k1",
        payment_method: "",
      }),
    ).toEqual({});
  });
});

describe("parseTxRow", () => {
  it("reads a server row and fills missing optional fields with null", () => {
    const row = parseTxRow({
      id: "t1",
      type: "expense",
      txn_date: "2026-11-10",
      name: "ข้าว",
      amount: "60.00",
      account_id: "a1",
    });

    expect(row).toMatchObject({
      id: "t1",
      category_id: null,
      note: null,
      installment_plan_id: null,
      account_id: "a1",
    });
  });

  it("returns null for a row it does not understand", () => {
    expect(parseTxRow({ id: "t1", type: "weird" })).toBeNull();
  });
});
