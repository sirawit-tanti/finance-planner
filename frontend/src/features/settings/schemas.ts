import { z } from "zod";
import { moneyString } from "../../lib/api/schemas";
import { isMoneyInput, normalizeMoneyInput } from "../../lib/format/moneyInput";

export const settingsResponseSchema = z.object({
  data: z.object({
    currency: z.string(),
    month_start_day: z.number(),
    default_salary_day: z.number().nullable(),
    emergency_fund_amount: moneyString,
    forecast_default_months: z.number(),
    locale_year: z.enum(["BE", "CE"]),
  }),
});
export type Settings = z.infer<typeof settingsResponseSchema>["data"];

export interface SettingsFormValues {
  locale_year: "BE" | "CE";
  month_start_day: string;
  default_salary_day: string;
  emergency_fund_amount: string;
  forecast_default_months: string;
}

const inRange = (min: number, max: number) => (v: string) =>
  /^\d{1,2}$/.test(v.trim()) && Number(v) >= min && Number(v) <= max;

export const settingsFormSchema = z.object({
  locale_year: z.enum(["BE", "CE"]),
  month_start_day: z.string().refine(inRange(1, 28), "ต้องเป็นเลข 1–28"),
  default_salary_day: z
    .string()
    .refine(
      (v) => v.trim() === "" || inRange(1, 31)(v),
      "ต้องเป็นเลข 1–31 หรือเว้นว่าง",
    ),
  emergency_fund_amount: z
    .string()
    .trim()
    .refine(isMoneyInput, "กรอกจำนวนเงินไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง"),
  forecast_default_months: z
    .string()
    .refine(inRange(1, 36), "ต้องเป็นเลข 1–36"),
});

export function settingsInitial(s: Settings): SettingsFormValues {
  return {
    locale_year: s.locale_year,
    month_start_day: String(s.month_start_day),
    default_salary_day:
      s.default_salary_day === null ? "" : String(s.default_salary_day),
    emergency_fund_amount: s.emergency_fund_amount,
    forecast_default_months: String(s.forecast_default_months),
  };
}

export function settingsBody(v: SettingsFormValues): Record<string, unknown> {
  return {
    locale_year: v.locale_year,
    month_start_day: Number(v.month_start_day),
    default_salary_day:
      v.default_salary_day.trim() === "" ? null : Number(v.default_salary_day),
    emergency_fund_amount: normalizeMoneyInput(v.emergency_fund_amount),
    forecast_default_months: Number(v.forecast_default_months),
  };
}
