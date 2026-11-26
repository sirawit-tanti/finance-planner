import { z } from "zod";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import { isMoneyInput, normalizeMoneyInput } from "../../lib/format/moneyInput";

const MONEY_MESSAGE = "กรอกจำนวนเงินไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง";
const money = z.string().trim().refine(isMoneyInput, MONEY_MESSAGE);
const validDate = z
  .string()
  .refine((v) => formatDate(v) !== EMPTY_DATE, "กรุณาเลือกวันที่ที่ถูกต้อง");
const dayOfMonth = z
  .string()
  .trim()
  .refine(
    (v) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 31,
    "ต้องเป็นเลข 1–31",
  );

export const ACCOUNT_TYPES = [
  { value: "savings", label: "ออมทรัพย์" },
  { value: "cash", label: "เงินสด" },
  { value: "ewallet", label: "e-wallet" },
  { value: "other", label: "อื่น ๆ" },
] as const;

export const accountFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "กรุณากรอกชื่อบัญชี")
    .max(255, "ชื่อยาวเกินไป"),
  type: z.enum(["savings", "cash", "ewallet", "other"]),
  opening_balance: money,
  opening_date: validDate,
});
export type AccountFormValues = z.infer<typeof accountFormSchema>;

export function accountBody(v: AccountFormValues): Record<string, unknown> {
  return {
    name: v.name.trim(),
    type: v.type,
    opening_balance: normalizeMoneyInput(v.opening_balance),
    opening_date: v.opening_date,
  };
}

export const cardFormSchema = z.object({
  name: z.string().trim().min(1, "กรุณากรอกชื่อบัตร").max(255, "ชื่อยาวเกินไป"),
  bank: z.string().trim().min(1, "กรุณากรอกธนาคาร").max(255, "ชื่อยาวเกินไป"),
  credit_limit: money,
  statement_day: dayOfMonth,
  due_day: dayOfMonth,
  pay_account_id: z.string(),
  opening_balance: money,
});
export type CardFormValues = z.infer<typeof cardFormSchema>;

export function cardBody(v: CardFormValues): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: v.name.trim(),
    bank: v.bank.trim(),
    credit_limit: normalizeMoneyInput(v.credit_limit),
    statement_day: Number(v.statement_day),
    due_day: Number(v.due_day),
    opening_balance: normalizeMoneyInput(v.opening_balance),
  };
  if (v.pay_account_id) body.pay_account_id = v.pay_account_id;

  return body;
}

/** The figures a person copies from the bank's bill. */
export const billFormSchema = z.object({
  interest_charged: money,
  fees_charged: money,
  min_payment: money,
});
export type BillFormValues = z.infer<typeof billFormSchema>;

export function billBody(v: BillFormValues): Record<string, unknown> {
  return {
    interest_charged: normalizeMoneyInput(v.interest_charged),
    fees_charged: normalizeMoneyInput(v.fees_charged),
    min_payment: normalizeMoneyInput(v.min_payment),
  };
}
