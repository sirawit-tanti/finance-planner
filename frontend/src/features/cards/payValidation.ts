import { z } from "zod";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import { formatMoney } from "../../lib/format/money";
import {
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "../../lib/format/moneyInput";
import { moneyCmp } from "../../lib/money/exact";
import type { Row } from "../../lib/sync/types";

export interface PayValues {
  account_id: string;
  payment_date: string;
  amount: string;
  note: string;
}

/** Catches the usual mistakes before the payment is queued. The server checks again (overpayment, statement cut-off dates). */
export function payFormSchema(outstanding: string, today: string) {
  return z.object({
    account_id: z.string().min(1, "กรุณาเลือกบัญชีที่ใช้ชำระ"),
    payment_date: z
      .string()
      .refine((v) => formatDate(v) !== EMPTY_DATE, "กรุณาเลือกวันที่ที่ถูกต้อง")
      .refine((v) => v <= today, "วันที่ต้องไม่เป็นอนาคต"),
    amount: z
      .string()
      .trim()
      .refine(
        isPositiveMoneyInput,
        "กรอกจำนวนเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)",
      )
      .refine(
        (v) =>
          !isPositiveMoneyInput(v) ||
          moneyCmp(normalizeMoneyInput(v), outstanding) <= 0,
        `เกินยอดค้างชำระ (${formatMoney(outstanding)})`,
      ),
    note: z.string().max(2000, "หมายเหตุยาวเกินไป"),
  });
}

/** The offline payload of a card payment (the same fields as POST /api/sync/push expects). */
export function buildPaymentPayload(statementId: string, v: PayValues): Row {
  return {
    statement_id: statementId,
    account_id: v.account_id,
    payment_date: v.payment_date,
    amount: normalizeMoneyInput(v.amount),
    note: v.note.trim() === "" ? null : v.note.trim(),
  };
}
