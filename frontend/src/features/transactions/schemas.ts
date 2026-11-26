import { z } from "zod";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import { isPositiveMoneyInput } from "../../lib/format/moneyInput";
import type { Row } from "../../lib/sync/types";

export const TX_TYPES = [
  "expense",
  "income",
  "card_purchase",
  "card_refund",
] as const;
export type TxType = (typeof TX_TYPES)[number];

export const CASH_METHODS = ["cash", "transfer", "debit"] as const;

export const TYPE_LABEL: Record<TxType, string> = {
  expense: "รายจ่าย",
  income: "รายรับ",
  card_purchase: "ซื้อด้วยบัตรเครดิต",
  card_refund: "คืนเงินเข้าบัตรเครดิต",
};

export const METHOD_LABEL: Record<string, string> = {
  cash: "เงินสด",
  transfer: "โอนเงิน",
  debit: "บัตรเดบิต",
  credit_card: "บัตรเครดิต",
};

export function isCardType(type: TxType): boolean {
  return type === "card_purchase" || type === "card_refund";
}

/** money coming in (shown with +) */
export function isInflow(type: TxType): boolean {
  return type === "income" || type === "card_refund";
}

// ---------------- a transaction row from the local mirror ----------------

const optionalString = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

const txRowSchema = z.object({
  id: z.string(),
  type: z.enum(TX_TYPES),
  txn_date: z.string(),
  name: z.string(),
  amount: z.string(),
  category_id: optionalString,
  note: optionalString,
  payment_method: optionalString,
  account_id: optionalString,
  credit_card_id: optionalString,
  installment_plan_id: optionalString,
  recurring_expense_id: optionalString,
  income_source_id: optionalString,
});

export type TxRow = z.infer<typeof txRowSchema>;

export function parseTxRow(data: Row): TxRow | null {
  const result = txRowSchema.safeParse(data);

  return result.success ? result.data : null;
}

// ---------------- the form ----------------

export interface TxFormValues {
  type: TxType;
  txn_date: string;
  name: string;
  amount: string;
  category_id: string;
  payment_method: string;
  account_id: string;
  credit_card_id: string;
  note: string;
}

/** `today` is a parameter so the rule "not in the future" can be tested. */
export function txFormSchema(today: string) {
  return z
    .object({
      type: z.enum(TX_TYPES),
      txn_date: z
        .string()
        .refine(
          (v) => formatDate(v) !== EMPTY_DATE,
          "กรุณาเลือกวันที่ที่ถูกต้อง",
        )
        .refine((v) => v >= "2000-01-01", "วันที่ต้องไม่ก่อนปี 2543")
        .refine((v) => v <= today, "วันที่ต้องไม่เป็นอนาคต"),
      name: z
        .string()
        .trim()
        .min(1, "กรุณากรอกชื่อรายการ")
        .max(255, "ชื่อยาวเกินไป"),
      amount: z
        .string()
        .trim()
        .refine(
          isPositiveMoneyInput,
          "กรอกจำนวนเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)",
        ),
      category_id: z.string(),
      payment_method: z.string(),
      account_id: z.string(),
      credit_card_id: z.string(),
      note: z.string().max(2000, "หมายเหตุยาวเกินไป"),
    })
    .superRefine((v, ctx) => {
      if (isCardType(v.type)) {
        if (!v.credit_card_id)
          ctx.addIssue({
            code: "custom",
            path: ["credit_card_id"],
            message: "กรุณาเลือกบัตรเครดิต",
          });

        return;
      }
      if (!v.account_id)
        ctx.addIssue({
          code: "custom",
          path: ["account_id"],
          message: "กรุณาเลือกบัญชี",
        });
      if (!(CASH_METHODS as readonly string[]).includes(v.payment_method)) {
        ctx.addIssue({
          code: "custom",
          path: ["payment_method"],
          message: "กรุณาเลือกวิธีชำระเงิน",
        });
      }
    });
}
