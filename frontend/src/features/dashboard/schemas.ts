import { z } from "zod";
import { moneyString } from "../../lib/api/schemas";
import { closingAfterSchema } from "../forecast/schemas";

const cardSchema = z.object({
  id: z.string(),
  name: z.string(),
  bank: z.string(),
  credit_limit: moneyString,
  issued: z
    .object({
      statement_id: z.string(),
      statement_date: z.string(),
      due_date: z.string(),
      statement_amount: moneyString,
      outstanding: moneyString,
      min_payment: moneyString,
      status: z.string(),
      is_overdue: z.boolean(),
    })
    .nullable(),
  open: z
    .object({ fresh_amount: moneyString, due_date: z.string().nullable() })
    .nullable(),
  total_owed: moneyString,
  available_credit: moneyString.nullable(),
});

const installmentItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  funding_type: z.string(),
  remaining_installments: z.number(),
  remaining_principal: moneyString,
  remaining_interest: moneyString,
  remaining_total: moneyString,
  next_due_date: z.string(),
  next_amount: moneyString,
});

const goalSchema = z.object({
  id: z.string(),
  name: z.string(),
  target_amount: moneyString,
  saved_amount: moneyString,
  progress_percent: moneyString,
  months_to_goal: z.number().nullable(),
});

export const dashboardSchema = z.object({
  as_of: z.string(),
  cash_now: moneyString,
  emergency_fund: moneyString,
  free_to_spend: moneyString,
  month: z.object({
    key: z.string(),
    start: z.string(),
    end: z.string(),
    is_partial: z.boolean(),
    income: moneyString,
    expense_recurring: moneyString,
    expense_general: moneyString,
    card_payments: moneyString,
    installments: moneyString,
    savings_reserved: moneyString,
    total_in: moneyString,
    total_out: moneyString,
    closing_cash: moneyString,
    min_balance: moneyString,
    risk: z.string(),
  }),
  obligations_before_next_income: z.object({
    amount: moneyString,
    until: z.string(),
    next_income_date: z.string().nullable(),
  }),
  cards: z.array(cardSchema),
  installments: z.object({
    active_count: z.number(),
    remaining_total: moneyString,
    debt_free_date: z.string().nullable(),
    items: z.array(installmentItemSchema),
  }),
  savings: z.object({
    recommended_monthly: moneyString,
    goals: z.array(goalSchema),
  }),
  forecast: z.object({
    closing_after: closingAfterSchema,
    lowest_balance: moneyString,
    risk_months: z.array(z.string()),
  }),
});

export const dashboardResponseSchema = z.object({ data: dashboardSchema });

export type Dashboard = z.infer<typeof dashboardSchema>;
