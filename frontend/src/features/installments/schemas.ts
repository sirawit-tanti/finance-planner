import { z } from "zod";
import { moneyString } from "../../lib/api/schemas";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import {
  isMoneyInput,
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "../../lib/format/moneyInput";
import { moneyCmp } from "../../lib/money/exact";

export const METHODS = [
  { value: "zero", label: "ผ่อน 0%" },
  { value: "flat", label: "ดอกเบี้ยคงที่ (Flat Rate)" },
  { value: "reducing", label: "ลดต้นลดดอก (Reducing Balance)" },
  { value: "effective", label: "อัตราดอกเบี้ยที่แท้จริงต่อปี (EIR)" },
] as const;

export const FREQUENCIES = [
  { value: "monthly", label: "รายเดือน" },
  { value: "biweekly", label: "ราย 2 สัปดาห์" },
  { value: "weekly", label: "รายสัปดาห์" },
  { value: "yearly", label: "รายปี" },
] as const;

export const FEE_MODES = [
  { value: "none", label: "ไม่มีค่าธรรมเนียม" },
  { value: "upfront", label: "จ่ายครั้งเดียวตอนเริ่ม" },
  { value: "spread", label: "เฉลี่ยทุกงวด" },
] as const;

export const FUNDING = [
  { value: "account", label: "ตัดจากบัญชี" },
  { value: "credit_card", label: "ผ่อนผ่านบัตรเครดิต" },
] as const;

export const RATE_HINT: Record<string, string> = {
  flat: "ดอกเบี้ย = เงินต้น × อัตรา × จำนวนปี แบ่งเท่ากันทุกงวด",
  reducing: "คิดจากเงินต้นคงเหลือ อัตราต่องวด = อัตราต่อปี ÷ จำนวนงวดต่อปี",
  effective: "กรอกอัตราที่แท้จริงต่อปี ระบบแปลงเป็นอัตราต่องวดให้",
};

export interface InstallmentFormValues {
  name: string;
  note: string;
  category_id: string;
  interest_method: string;
  annual_rate_percent: string;
  price: string;
  down_payment: string;
  term_count: string;
  frequency: string;
  start_date: string;
  first_due_date: string;
  fee_amount: string;
  fee_mode: string;
  funding_type: string;
  credit_card_id: string;
  account_id: string;
}

const RATE = /^\d{1,3}(\.\d{1,6})?$/;
const oneOf = (list: readonly { value: string }[]) => (v: string) =>
  list.some((i) => i.value === v);
const validDate = z
  .string()
  .refine((v) => formatDate(v) !== EMPTY_DATE, "กรุณาเลือกวันที่ที่ถูกต้อง");
const MONEY_MSG = "กรอกจำนวนเงินไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง";

export const installmentFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "กรุณากรอกชื่อสินค้า/รายการ")
      .max(255, "ชื่อยาวเกินไป"),
    note: z.string().max(2000, "หมายเหตุยาวเกินไป"),
    category_id: z.string(),
    interest_method: z.string().refine(oneOf(METHODS), "เลือกรูปแบบดอกเบี้ย"),
    annual_rate_percent: z.string(),
    price: z
      .string()
      .trim()
      .refine(
        isPositiveMoneyInput,
        "กรอกราคามากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)",
      ),
    down_payment: z.string().trim().refine(isMoneyInput, MONEY_MSG),
    term_count: z
      .string()
      .trim()
      .refine(
        (v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 360,
        "จำนวนงวดต้องเป็นเลข 1–360",
      ),
    frequency: z.string().refine(oneOf(FREQUENCIES), "เลือกความถี่"),
    start_date: validDate,
    first_due_date: validDate,
    fee_amount: z.string().trim().refine(isMoneyInput, MONEY_MSG),
    fee_mode: z.string().refine(oneOf(FEE_MODES), "เลือกวิธีจ่ายค่าธรรมเนียม"),
    funding_type: z.string().refine(oneOf(FUNDING), "เลือกแหล่งเงิน"),
    credit_card_id: z.string(),
    account_id: z.string(),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    if (
      v.interest_method !== "zero" &&
      !RATE.test(v.annual_rate_percent.trim())
    ) {
      issue(
        "annual_rate_percent",
        "กรอกอัตราดอกเบี้ยต่อปี (%) ทศนิยมไม่เกิน 6 ตำแหน่ง",
      );
    }
    if (isPositiveMoneyInput(v.price) && isMoneyInput(v.down_payment)) {
      if (
        moneyCmp(
          normalizeMoneyInput(v.down_payment),
          normalizeMoneyInput(v.price),
        ) >= 0
      ) {
        issue("down_payment", "เงินดาวน์ต้องน้อยกว่าราคา");
      }
    }
    if (
      formatDate(v.start_date) !== EMPTY_DATE &&
      formatDate(v.first_due_date) !== EMPTY_DATE &&
      v.first_due_date < v.start_date
    ) {
      issue("first_due_date", "วันชำระงวดแรกต้องไม่ก่อนวันที่เริ่มผ่อน");
    }
    if (
      isMoneyInput(v.fee_amount) &&
      moneyCmp(normalizeMoneyInput(v.fee_amount), "0") > 0 &&
      v.fee_mode === "none"
    ) {
      issue("fee_mode", "มีค่าธรรมเนียม กรุณาเลือกวิธีจ่าย");
    }
    if (v.funding_type === "credit_card" && !v.credit_card_id)
      issue("credit_card_id", "กรุณาเลือกบัตรเครดิต");
    if (v.funding_type === "account" && !v.account_id)
      issue("account_id", "กรุณาเลือกบัญชี");
  });

/** The request body shared by simulate, create and the what-if "add_installment" change. */
export function buildInstallmentBody(
  v: InstallmentFormValues,
): Record<string, unknown> {
  const hasFee = moneyCmp(normalizeMoneyInput(v.fee_amount), "0") > 0;
  const isCard = v.funding_type === "credit_card";

  return {
    name: v.name.trim(),
    note: v.note.trim() === "" ? null : v.note.trim(),
    category_id: v.category_id === "" ? null : v.category_id,
    interest_method: v.interest_method,
    annual_rate_percent:
      v.interest_method === "zero" ? "0" : v.annual_rate_percent.trim(),
    price: normalizeMoneyInput(v.price),
    down_payment: normalizeMoneyInput(v.down_payment),
    term_count: Number(v.term_count),
    frequency: v.frequency,
    start_date: v.start_date,
    first_due_date: v.first_due_date,
    fee_amount: normalizeMoneyInput(v.fee_amount),
    fee_mode: hasFee ? v.fee_mode : "none",
    funding_type: v.funding_type,
    credit_card_id: isCard ? v.credit_card_id : null,
    account_id: isCard ? null : v.account_id,
  };
}

/** Same day next month; day 31 in a short month becomes the last day of that month. */
export function addOneMonth(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (m === null) return ymd;

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();

  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

// ---------------- server answers ----------------

export const comparisonSchema = z.object({
  final_closing_delta: moneyString,
  lowest_balance_before: moneyString,
  lowest_balance_after: moneyString,
  extra_debt_service: moneyString,
  extra_interest: moneyString,
  savings_reserved_delta: moneyString,
  new_risk_months: z.array(z.string()),
  resolved_risk_months: z.array(z.string()),
  months: z.array(
    z.object({
      key: z.string(),
      closing_before: moneyString,
      closing_after: moneyString,
      closing_delta: moneyString,
      min_before: moneyString,
      min_after: moneyString,
      risk_before: z.string(),
      risk_after: z.string(),
    }),
  ),
});
export type Comparison = z.infer<typeof comparisonSchema>;

export const simulationSchema = z.object({
  data: z.object({
    schedule: z.array(
      z.object({
        installment_no: z.number(),
        due_date: z.string(),
        principal: moneyString,
        interest: moneyString,
        fee: moneyString,
        total_due: moneyString,
        remaining_principal: moneyString,
      }),
    ),
    totals: z.object({
      financed_amount: moneyString,
      principal: moneyString,
      interest: moneyString,
      fees: moneyString,
      payable: moneyString,
      monthly_payment: moneyString,
      effective_annual_rate_percent: moneyString.nullable(),
    }),
    impact: comparisonSchema,
  }),
});
export type Simulation = z.infer<typeof simulationSchema>["data"];

export const quoteSchema = z.object({
  data: z.object({
    remaining_principal: moneyString,
    remaining_interest: moneyString,
    remaining_fees: moneyString,
    scheduled_remaining: moneyString,
    interest_discount: moneyString,
    early_fee: moneyString,
    payoff_amount: moneyString,
    remaining_installments: z.number(),
  }),
});
export type PayoffQuote = z.infer<typeof quoteSchema>["data"];
