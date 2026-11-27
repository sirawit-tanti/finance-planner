import { z } from "zod";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import {
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "../../lib/format/moneyInput";
import type { ExpenseRule, IncomeRule, PlannedRow } from "./rows";

export const FREQ_OPTIONS = [
  { value: "monthly", label: "รายเดือน" },
  { value: "weekly", label: "รายสัปดาห์" },
  { value: "biweekly", label: "ราย 2 สัปดาห์" },
  { value: "yearly", label: "รายปี" },
] as const;

export const SHIFT_OPTIONS = [
  { value: "none", label: "ตามวันที่กำหนด" },
  {
    value: "previous_weekday",
    label: "เลื่อนไปวันธรรมดาก่อนหน้า (ถ้าตรงเสาร์-อาทิตย์)",
  },
  {
    value: "next_weekday",
    label: "เลื่อนไปวันธรรมดาถัดไป (ถ้าตรงเสาร์-อาทิตย์)",
  },
] as const;

export const PAYMENT_METHODS = [
  { value: "transfer", label: "โอนเงิน" },
  { value: "cash", label: "เงินสด" },
  { value: "auto_debit", label: "หักบัญชีอัตโนมัติ" },
  { value: "credit_card", label: "บัตรเครดิต" },
] as const;

const AMOUNT_MESSAGE = "กรอกจำนวนเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)";
const validDate = (v: string): boolean => formatDate(v) !== EMPTY_DATE;

export interface ScheduleValues {
  frequency: string;
  /** day of month (monthly / yearly) */
  day: string;
  /** 1-7 (weekly / biweekly) */
  weekday: string;
  start_date: string;
  end_date: string;
  shift_rule: string;
}

type AddIssue = (path: string, message: string) => void;

function isDayRule(frequency: string): boolean {
  return frequency === "monthly" || frequency === "yearly";
}

function scheduleIssues(v: ScheduleValues, add: AddIssue): void {
  if (isDayRule(v.frequency)) {
    if (
      !/^\d{1,2}$/.test(v.day.trim()) ||
      Number(v.day) < 1 ||
      Number(v.day) > 31
    )
      add("day", "วันที่ต้องเป็นเลข 1–31");
  } else if (!/^[1-7]$/.test(v.weekday)) {
    add("weekday", "กรุณาเลือกวันในสัปดาห์");
  }
  if (!validDate(v.start_date)) add("start_date", "กรุณาเลือกวันที่ที่ถูกต้อง");
  if (v.end_date !== "") {
    if (!validDate(v.end_date)) add("end_date", "กรุณาเลือกวันที่ที่ถูกต้อง");
    else if (validDate(v.start_date) && v.end_date < v.start_date)
      add("end_date", "วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่มต้น");
  }
}

const scheduleShape = {
  name: z.string().trim().min(1, "กรุณากรอกชื่อ").max(255, "ชื่อยาวเกินไป"),
  amount: z.string().trim().refine(isPositiveMoneyInput, AMOUNT_MESSAGE),
  frequency: z.enum(["monthly", "weekly", "biweekly", "yearly"]),
  day: z.string(),
  weekday: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  shift_rule: z.enum(["none", "previous_weekday", "next_weekday"]),
  is_active: z.boolean(),
};

// ---------------- recurring income ----------------

export interface IncomeFormValues extends ScheduleValues {
  name: string;
  amount: string;
  account_id: string;
  is_active: boolean;
}

export const incomeFormSchema = z
  .object({
    ...scheduleShape,
    account_id: z.string().min(1, "กรุณาเลือกบัญชีที่รับเงิน"),
  })
  .superRefine((v, ctx) =>
    scheduleIssues(v, (path, message) =>
      ctx.addIssue({ code: "custom", path: [path], message }),
    ),
  );

function scheduleBody(v: ScheduleValues) {
  return {
    frequency: v.frequency,
    weekday: isDayRule(v.frequency) ? null : Number(v.weekday),
    start_date: v.start_date,
    end_date: v.end_date === "" ? null : v.end_date,
    shift_rule: v.shift_rule,
  };
}

export function incomeBody(v: IncomeFormValues): Record<string, unknown> {
  return {
    name: v.name.trim(),
    amount: normalizeMoneyInput(v.amount),
    ...scheduleBody(v),
    pay_day: isDayRule(v.frequency) ? Number(v.day) : null,
    account_id: v.account_id,
    is_active: v.is_active,
  };
}

export function incomeInitial(
  rule: IncomeRule | null,
  defaultAccountId: string,
  today: string,
): IncomeFormValues {
  if (rule === null) {
    return {
      name: "",
      amount: "",
      frequency: "monthly",
      day: "",
      weekday: "",
      start_date: today,
      end_date: "",
      shift_rule: "none",
      account_id: defaultAccountId,
      is_active: true,
    };
  }

  return {
    name: rule.name,
    amount: rule.amount,
    frequency: rule.frequency,
    day: rule.dayOfMonth === null ? "" : String(rule.dayOfMonth),
    weekday: rule.weekday === null ? "" : String(rule.weekday),
    start_date: rule.startDate,
    end_date: rule.endDate ?? "",
    shift_rule: rule.shiftRule,
    account_id: rule.accountId ?? defaultAccountId,
    is_active: rule.isActive,
  };
}

// ---------------- recurring expenses ----------------

export interface ExpenseFormValues extends ScheduleValues {
  name: string;
  amount: string;
  category_id: string;
  payment_method: string;
  account_id: string;
  credit_card_id: string;
  is_variable: boolean;
  note: string;
  is_active: boolean;
}

export const expenseFormSchema = z
  .object({
    ...scheduleShape,
    category_id: z.string().min(1, "กรุณาเลือกหมวดหมู่"),
    payment_method: z.enum(["transfer", "cash", "auto_debit", "credit_card"]),
    account_id: z.string(),
    credit_card_id: z.string(),
    is_variable: z.boolean(),
    note: z.string().max(2000, "หมายเหตุยาวเกินไป"),
  })
  .superRefine((v, ctx) => {
    const add: AddIssue = (path, message) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    scheduleIssues(v, add);
    if (v.payment_method === "credit_card") {
      if (v.credit_card_id === "")
        add("credit_card_id", "กรุณาเลือกบัตรเครดิต");
    } else if (v.account_id === "") {
      add("account_id", "กรุณาเลือกบัญชีที่ตัดชำระ");
    }
  });

export function expenseBody(v: ExpenseFormValues): Record<string, unknown> {
  const isCard = v.payment_method === "credit_card";

  return {
    name: v.name.trim(),
    category_id: v.category_id,
    amount: normalizeMoneyInput(v.amount),
    is_variable: v.is_variable,
    ...scheduleBody(v),
    due_day: isDayRule(v.frequency) ? Number(v.day) : null,
    is_active: v.is_active,
    payment_method: v.payment_method,
    account_id: isCard ? null : v.account_id,
    credit_card_id: isCard ? v.credit_card_id : null,
    note: v.note.trim() === "" ? null : v.note.trim(),
  };
}

export function expenseInitial(
  rule: ExpenseRule | null,
  defaultAccountId: string,
  defaultCardId: string,
  today: string,
): ExpenseFormValues {
  if (rule === null) {
    return {
      name: "",
      amount: "",
      category_id: "",
      frequency: "monthly",
      day: "",
      weekday: "",
      start_date: today,
      end_date: "",
      shift_rule: "none",
      payment_method: "transfer",
      account_id: defaultAccountId,
      credit_card_id: defaultCardId,
      is_variable: false,
      note: "",
      is_active: true,
    };
  }

  return {
    name: rule.name,
    amount: rule.amount,
    category_id: rule.categoryId ?? "",
    frequency: rule.frequency,
    day: rule.dayOfMonth === null ? "" : String(rule.dayOfMonth),
    weekday: rule.weekday === null ? "" : String(rule.weekday),
    start_date: rule.startDate,
    end_date: rule.endDate ?? "",
    shift_rule: rule.shiftRule,
    payment_method: rule.paymentMethod,
    account_id: rule.accountId ?? defaultAccountId,
    credit_card_id: rule.cardId ?? defaultCardId,
    is_variable: rule.isVariable,
    note: rule.note ?? "",
    is_active: rule.isActive,
  };
}

// ---------------- planned one-off items ----------------

export interface PlannedFormValues {
  name: string;
  amount: string;
  planned_date: string;
  category_id: string;
  account_id: string;
}

export const plannedFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "กรุณากรอกชื่อรายการ")
    .max(255, "ชื่อยาวเกินไป"),
  amount: z.string().trim().refine(isPositiveMoneyInput, AMOUNT_MESSAGE),
  planned_date: z.string().refine(validDate, "กรุณาเลือกวันที่ที่ถูกต้อง"),
  category_id: z.string(),
  account_id: z.string().min(1, "กรุณาเลือกบัญชี"),
});

export function plannedBody(
  kind: string,
  v: PlannedFormValues,
  status = "planned",
): Record<string, unknown> {
  return {
    kind,
    name: v.name.trim(),
    amount: normalizeMoneyInput(v.amount),
    planned_date: v.planned_date,
    category_id: v.category_id === "" ? null : v.category_id,
    account_id: v.account_id,
    status,
  };
}

export function plannedInitial(
  row: PlannedRow | null,
  defaultAccountId: string,
  today: string,
): PlannedFormValues {
  return row === null
    ? {
        name: "",
        amount: "",
        planned_date: today,
        category_id: "",
        account_id: defaultAccountId,
      }
    : {
        name: row.name,
        amount: row.amount,
        planned_date: row.date,
        category_id: row.categoryId ?? "",
        account_id: row.accountId ?? defaultAccountId,
      };
}
