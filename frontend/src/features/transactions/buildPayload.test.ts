import { describe, expect, it } from "vitest";
import { buildTxPayload } from "./buildPayload";
import type { TxFormValues } from "./schemas";

const base: TxFormValues = {
  type: "expense",
  txn_date: "2026-11-10",
  name: " ข้าว ",
  amount: "120.5",
  category_id: "",
  payment_method: "transfer",
  account_id: "a1",
  credit_card_id: "k1",
  note: "  ",
};

describe("buildTxPayload", () => {
  it("builds a cash payload: account set, card cleared, amount normalized, empty fields null", () => {
    expect(buildTxPayload(base)).toEqual({
      type: "expense",
      txn_date: "2026-11-10",
      name: "ข้าว",
      amount: "120.50",
      category_id: null,
      note: null,
      payment_method: "transfer",
      account_id: "a1",
      credit_card_id: null,
    });
  });

  it("builds a card payload: card set, account cleared, method forced to credit_card", () => {
    expect(
      buildTxPayload({
        ...base,
        type: "card_purchase",
        category_id: "c1",
        note: "x",
      }),
    ).toEqual({
      type: "card_purchase",
      txn_date: "2026-11-10",
      name: "ข้าว",
      amount: "120.50",
      category_id: "c1",
      note: "x",
      payment_method: "credit_card",
      account_id: null,
      credit_card_id: "k1",
    });
  });
});
