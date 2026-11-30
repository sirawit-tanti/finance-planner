import { z } from "zod";
import { moneyString } from "../../lib/api/schemas";

const monthTotals = z.object({
  income: moneyString,
  spending: moneyString,
  net: moneyString,
  installment_interest: moneyString,
  card_interest: moneyString,
  savings_added: moneyString,
  cash_expense: moneyString,
  card_payments: moneyString,
  installment_payments: moneyString,
  cash_out: moneyString,
  cash_net: moneyString,
});
const monthRow = monthTotals.extend({ month: z.string() });
const trio = z.object({
  income: moneyString,
  spending: moneyString,
  net: moneyString,
});

export const reportSchema = z.object({
  range: z.object({
    from: z.string(),
    to: z.string(),
    months: z.array(z.string()),
    previous_from: z.string(),
    previous_to: z.string(),
  }),
  monthly: z.object({ rows: z.array(monthRow), totals: monthTotals }),
  categories: z.object({
    total: moneyString,
    items: z.array(
      z.object({
        category_id: z.string().nullable(),
        name: z.string(),
        amount: moneyString,
        percent: moneyString.nullable(),
      }),
    ),
  }),
  debt: z.object({
    cards: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        bank: z.string(),
        credit_limit: moneyString,
        total_owed: moneyString,
        utilization_percent: moneyString.nullable(),
      }),
    ),
    installments: z.object({
      remaining_principal: moneyString,
      remaining_interest: moneyString,
      remaining_fees: moneyString,
      interest_paid: moneyString,
      plans: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          status: z.string(),
          remaining_installments: z.number(),
          paid_installments: z.number(),
          remaining_principal: moneyString,
          remaining_interest: moneyString,
          remaining_fees: moneyString,
          interest_paid: moneyString,
        }),
      ),
    }),
    projection: z.array(
      z.object({ month: z.string(), remaining_principal: moneyString }),
    ),
  }),
  savings: z.object({
    goals: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        target_amount: moneyString,
        saved_amount: moneyString,
        percent: moneyString,
      }),
    ),
    monthly: z.array(
      z.object({
        month: z.string(),
        added: moneyString,
        cumulative: moneyString,
      }),
    ),
  }),
  comparison: z.object({ current: trio, previous: trio, delta: trio }),
});

export const reportResponseSchema = z.object({ data: reportSchema });

export type Report = z.infer<typeof reportSchema>;
export type ReportMonthRow = Report["monthly"]["rows"][number];
export type ExportSection =
  | "monthly"
  | "cash_flow"
  | "categories"
  | "cards"
  | "installments"
  | "debt_projection"
  | "savings"
  | "savings_monthly"
  | "comparison";
