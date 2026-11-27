import { normalizeMoneyInput } from "../../lib/format/moneyInput";
import type { Row } from "../../lib/sync/types";
import type { ExpenseRule, IncomeRule } from "./rows";

/**
 * The offline payload that records ONE occurrence of a recurring item as a real transaction.
 * (rule id, original occurrence date) is what makes the server stop expecting it and
 * what a unique index uses to refuse recording the same occurrence twice.
 */
export function incomeSettlementPayload(
  rule: IncomeRule,
  occurrence: string,
  txnDate: string,
  amount: string,
): Row {
  return {
    type: "income",
    txn_date: txnDate,
    name: rule.name,
    amount: normalizeMoneyInput(amount),
    category_id: null,
    note: null,
    payment_method: "transfer",
    account_id: rule.accountId,
    credit_card_id: null,
    income_source_id: rule.id,
    occurrence_date: occurrence,
  };
}

export function expenseSettlementPayload(
  rule: ExpenseRule,
  occurrence: string,
  txnDate: string,
  amount: string,
): Row {
  const common = {
    txn_date: txnDate,
    name: rule.name,
    amount: normalizeMoneyInput(amount),
    category_id: rule.categoryId,
    note: null,
    recurring_expense_id: rule.id,
    occurrence_date: occurrence,
  };

  // A card-paid bill is a card purchase (no cash leaves until the card bill is paid).
  return rule.paymentMethod === "credit_card"
    ? {
        ...common,
        type: "card_purchase",
        payment_method: "credit_card",
        account_id: null,
        credit_card_id: rule.cardId,
      }
    : {
        ...common,
        type: "expense",
        payment_method: rule.paymentMethod === "cash" ? "cash" : "transfer",
        account_id: rule.accountId,
        credit_card_id: null,
      };
}
