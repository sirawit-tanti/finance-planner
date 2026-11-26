import { z } from "zod";
import { moneyCmp, moneySum } from "../../lib/money/exact";
import type { Row } from "../../lib/sync/types";

const optionalString = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  interest_method: z.string(),
  annual_rate_percent: z.string(),
  price: z.string(),
  financed_amount: z.string(),
  term_count: z.coerce.number(),
  frequency: z.string(),
  funding_type: z.string(),
  credit_card_id: optionalString,
  account_id: optionalString,
  status: z.string(),
  total_interest: z.string(),
  total_payable: z.string(),
});

export interface PlanRow {
  id: string;
  name: string;
  method: string;
  rate: string;
  price: string;
  financed: string;
  termCount: number;
  frequency: string;
  funding: string;
  cardId: string | null;
  accountId: string | null;
  status: string;
  totalInterest: string;
  totalPayable: string;
}

export function parsePlan(data: Row): PlanRow | null {
  const r = planSchema.safeParse(data);
  if (!r.success) return null;

  return {
    id: r.data.id,
    name: r.data.name,
    method: r.data.interest_method,
    rate: r.data.annual_rate_percent,
    price: r.data.price,
    financed: r.data.financed_amount,
    termCount: r.data.term_count,
    frequency: r.data.frequency,
    funding: r.data.funding_type,
    cardId: r.data.credit_card_id,
    accountId: r.data.account_id,
    status: r.data.status,
    totalInterest: r.data.total_interest,
    totalPayable: r.data.total_payable,
  };
}

const itemSchema = z.object({
  id: z.string(),
  plan_id: z.string(),
  installment_no: z.coerce.number(),
  due_date: z.string(),
  principal_part: z.string(),
  interest_part: z.string(),
  fee_part: z.string(),
  total_due: z.string(),
  status: z.string(),
  paid_date: optionalString,
});

export interface ItemRow {
  id: string;
  planId: string;
  no: number;
  dueDate: string;
  principal: string;
  interest: string;
  fee: string;
  total: string;
  status: string;
  paidDate: string | null;
}

export function parseItem(data: Row): ItemRow | null {
  const r = itemSchema.safeParse(data);
  if (!r.success) return null;

  return {
    id: r.data.id,
    planId: r.data.plan_id,
    no: r.data.installment_no,
    dueDate: r.data.due_date,
    principal: r.data.principal_part,
    interest: r.data.interest_part,
    fee: r.data.fee_part,
    total: r.data.total_due,
    status: r.data.status,
    paidDate: r.data.paid_date,
  };
}

export interface PlanView extends PlanRow {
  items: ItemRow[];
  /** regular installments (no. >= 1) not paid yet */
  pendingCount: number;
  paidCount: number;
  /** everything still to pay, including a pending upfront fee */
  remainingTotal: string;
  remainingInterest: string;
  nextDue: ItemRow | null;
  overdueCount: number;
}

const STATUS_ORDER: Record<string, number> = {
  active: 0,
  completed: 1,
  closed_early: 2,
  cancelled: 3,
};

/** Active plans first, then by name. Totals come from the pending rows of the local mirror. */
export function buildPlanViews(
  plans: PlanRow[],
  items: ItemRow[],
  today: string,
): PlanView[] {
  const byPlan = new Map<string, ItemRow[]>();
  for (const item of items)
    byPlan.set(item.planId, [...(byPlan.get(item.planId) ?? []), item]);

  return plans
    .map((plan): PlanView => {
      const own = (byPlan.get(plan.id) ?? []).sort((a, b) => a.no - b.no);
      const pending = own.filter((i) => i.status === "pending");

      return {
        ...plan,
        items: own,
        pendingCount: pending.filter((i) => i.no >= 1).length,
        paidCount: own.filter((i) => i.status === "paid" && i.no >= 1).length,
        remainingTotal: moneySum(pending.map((i) => i.total)),
        remainingInterest: moneySum(pending.map((i) => i.interest)),
        nextDue: pending[0] ?? null,
        overdueCount: pending.filter(
          (i) => i.dueDate < today && moneyCmp(i.total, "0") > 0,
        ).length,
      };
    })
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
        a.name.localeCompare(b.name, "th"),
    );
}
