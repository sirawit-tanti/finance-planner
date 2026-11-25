import { z } from "zod";
import { moneyString } from "../../lib/api/schemas";

/** PHP encodes an empty array as [] instead of {}; both mean "nothing". */
export const closingAfterSchema = z.preprocess(
  (value) => (Array.isArray(value) ? {} : value),
  z.record(z.string(), moneyString),
);

export type Risk = "ok" | "below_reserve" | "negative";

/** An unknown level (a newer server) is treated as "ok" rather than breaking the page. */
export function normalizeRisk(value: string): Risk {
  return value === "negative" || value === "below_reserve" ? value : "ok";
}

const eventSchema = z.object({
  date: z.string(),
  label: z.string(),
  kind: z.string(),
  direction: z.string(),
  amount: moneyString,
  source_type: z.string().nullable(),
  source_id: z.string().nullable(),
  principal: moneyString.nullable(),
  interest: moneyString.nullable(),
  fee: moneyString.nullable(),
});

const monthSchema = z.object({
  key: z.string(),
  start: z.string(),
  end: z.string(),
  is_partial: z.boolean(),
  opening_cash: moneyString,
  income_recurring: moneyString,
  income_planned: moneyString,
  expense_recurring: moneyString,
  expense_planned: moneyString,
  expense_general: moneyString,
  card_payments: moneyString,
  installments_total: moneyString,
  installment_principal: moneyString,
  installment_interest: moneyString,
  installment_fees: moneyString,
  savings_reserved: moneyString,
  total_in: moneyString,
  total_out: moneyString,
  closing_cash: moneyString,
  min_balance: moneyString,
  min_balance_date: z.string(),
  reserved_cumulative: moneyString,
  free_cash: moneyString,
  risk: z.string(),
  events: z.array(eventSchema),
});

export const forecastSchema = z.object({
  from: z.string(),
  to: z.string(),
  horizon_months: z.number(),
  generated_at: z.string(),
  data_version: z.number(),
  opening_cash: moneyString,
  emergency_fund: moneyString,
  summary: z.object({
    final_closing: moneyString,
    lowest_balance: moneyString,
    risk_months: z.array(z.string()),
    total_installments: moneyString,
    total_interest: moneyString,
    closing_after: closingAfterSchema,
    recommended_monthly_saving: moneyString,
  }),
  months: z.array(monthSchema),
});

export const forecastResponseSchema = z.object({
  data: forecastSchema,
  cached: z.boolean(),
});

export type Forecast = z.infer<typeof forecastSchema>;
export type ForecastMonth = Forecast["months"][number];
export type ForecastEvent = ForecastMonth["events"][number];
