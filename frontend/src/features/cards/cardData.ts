import { z } from "zod";
import {
  moneyCmp,
  moneyDiff,
  moneyFloor0,
  moneySum,
} from "../../lib/money/exact";
import type { Row } from "../../lib/sync/types";

const optionalString = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

const statementSchema = z.object({
  id: z.string(),
  credit_card_id: z.string(),
  cycle_start: z.string(),
  statement_date: z.string(),
  due_date: z.string(),
  statement_amount: z.string(),
  paid_amount: z.string(),
  min_payment: z.string(),
  interest_charged: z.string(),
  fees_charged: z.string(),
});

export interface StatementRow {
  id: string;
  cardId: string;
  cycleStart: string;
  statementDate: string;
  dueDate: string;
  amount: string;
  paid: string;
  minPayment: string;
  interest: string;
  fees: string;
}

export function parseStatement(data: Row): StatementRow | null {
  const r = statementSchema.safeParse(data);
  if (!r.success) return null;

  return {
    id: r.data.id,
    cardId: r.data.credit_card_id,
    cycleStart: r.data.cycle_start,
    statementDate: r.data.statement_date,
    dueDate: r.data.due_date,
    amount: r.data.statement_amount,
    paid: r.data.paid_amount,
    minPayment: r.data.min_payment,
    interest: r.data.interest_charged,
    fees: r.data.fees_charged,
  };
}

const paymentSchema = z.object({
  id: z.string(),
  statement_id: z.string(),
  account_id: optionalString,
  payment_date: z.string(),
  amount: z.string(),
  note: optionalString,
});

export interface PaymentRow {
  id: string;
  statementId: string;
  accountId: string | null;
  date: string;
  amount: string;
  note: string | null;
}

/** dirty = not synced yet. deleted = the user removed it (the server may still count it until the sync). */
export interface PaymentItem extends PaymentRow {
  dirty: boolean;
  deleted: boolean;
}

export function parsePayment(data: Row): PaymentRow | null {
  const r = paymentSchema.safeParse(data);
  if (!r.success) return null;

  return {
    id: r.data.id,
    statementId: r.data.statement_id,
    accountId: r.data.account_id,
    date: r.data.payment_date,
    amount: r.data.amount,
    note: r.data.note,
  };
}

export type StatementStatus = "unpaid" | "partial" | "paid";

export interface StatementView extends StatementRow {
  /** what the server counted + payments made offline - deletions made offline */
  effectivePaid: string;
  /** never negative */
  outstanding: string;
  status: StatementStatus;
  /** the statement date has passed (the bill exists) */
  issued: boolean;
  isOverdue: boolean;
  /** the latest issued bill of its card that still has something to pay */
  payable: boolean;
  /** an older issued bill with a balance: that balance was carried into the next bill */
  carriedForward: boolean;
  /** payments not synced yet */
  pendingCount: number;
  /** visible payments, newest first */
  payments: PaymentItem[];
}

/**
 * Combines the server's figures with changes still in the outbox, so a payment made offline
 * shows at once. Display only: the server recalculates every statement when the sync arrives.
 * Newest statement first.
 */
export function buildStatementViews(
  statements: StatementRow[],
  payments: PaymentItem[],
  today: string,
): StatementView[] {
  const byStatement = new Map<string, PaymentItem[]>();
  for (const p of payments)
    byStatement.set(p.statementId, [
      ...(byStatement.get(p.statementId) ?? []),
      p,
    ]);

  const latestIssued = new Map<string, string>();
  for (const s of [...statements].sort((a, b) =>
    a.statementDate < b.statementDate ? -1 : 1,
  )) {
    if (s.statementDate <= today) latestIssued.set(s.cardId, s.id);
  }

  const views = statements.map((s): StatementView => {
    const own = byStatement.get(s.id) ?? [];
    const added = own.filter((p) => p.dirty && !p.deleted).map((p) => p.amount);
    const removed = own
      .filter((p) => p.dirty && p.deleted)
      .map((p) => p.amount);

    const effectivePaid = moneyDiff(
      moneySum([s.paid, ...added]),
      moneySum(removed),
    );
    const outstanding = moneyFloor0(moneyDiff(s.amount, effectivePaid));
    const owes = moneyCmp(outstanding, "0") > 0;
    const issued = s.statementDate <= today;
    const isLatest = latestIssued.get(s.cardId) === s.id;

    return {
      ...s,
      effectivePaid,
      outstanding,
      status: !owes
        ? "paid"
        : moneyCmp(effectivePaid, "0") <= 0
          ? "unpaid"
          : "partial",
      issued,
      isOverdue: owes && today > s.dueDate,
      payable: issued && isLatest && owes,
      carriedForward: issued && !isLatest && owes,
      pendingCount: own.filter((p) => p.dirty).length,
      payments: own
        .filter((p) => !p.deleted)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    };
  });

  return views.sort((a, b) =>
    a.statementDate < b.statementDate
      ? 1
      : a.statementDate > b.statementDate
        ? -1
        : 0,
  );
}
