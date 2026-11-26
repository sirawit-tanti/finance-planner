import { normalizeMoneyInput } from "../../lib/format/moneyInput";
import type { Row } from "../../lib/sync/types";
import { isCardType, type TxFormValues } from "./schemas";

/**
 * The full writable form, the same fields as the REST request. The unused side is sent as null
 * (the server accepts null for "prohibited" fields) so editing a row from a card to an account
 * (or back) also clears the old link in the local mirror.
 */
export function buildTxPayload(v: TxFormValues): Row {
  const common = {
    type: v.type,
    txn_date: v.txn_date,
    name: v.name.trim(),
    amount: normalizeMoneyInput(v.amount),
    category_id: v.category_id === "" ? null : v.category_id,
    note: v.note.trim() === "" ? null : v.note.trim(),
  };

  return isCardType(v.type)
    ? {
        ...common,
        payment_method: "credit_card",
        account_id: null,
        credit_card_id: v.credit_card_id,
      }
    : {
        ...common,
        payment_method: v.payment_method,
        account_id: v.account_id,
        credit_card_id: null,
      };
}
