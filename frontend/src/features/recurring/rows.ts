import type { MirrorRecord } from "../../lib/sync/types";
import { int, str } from "../reference/refs";
import type { OverrideInfo, Schedule } from "./occurrences";

interface RuleBase {
  id: string;
  name: string;
  amount: string;
  frequency: string;
  dayOfMonth: number | null;
  weekday: number | null;
  startDate: string;
  endDate: string | null;
  shiftRule: string;
  accountId: string | null;
  isActive: boolean;
}

export type IncomeRule = RuleBase;

export interface ExpenseRule extends RuleBase {
  categoryId: string | null;
  paymentMethod: string;
  cardId: string | null;
  isVariable: boolean;
  note: string | null;
}

export interface PlannedRow {
  id: string;
  kind: string;
  name: string;
  amount: string;
  date: string;
  categoryId: string | null;
  accountId: string | null;
  status: string;
}

export interface OverrideRow {
  id: string;
  sourceType: string;
  sourceId: string;
  date: string;
  amount: string | null;
  skipped: boolean;
}

function base(r: MirrorRecord, dayKey: "pay_day" | "due_day"): RuleBase | null {
  const d = r.data;
  const name = str(d, "name");
  const amount = str(d, "amount");
  const frequency = str(d, "frequency");
  const startDate = str(d, "start_date");
  if (
    name === null ||
    amount === null ||
    frequency === null ||
    startDate === null
  )
    return null;

  return {
    id: r.id,
    name,
    amount,
    frequency,
    dayOfMonth: int(d, dayKey),
    weekday: int(d, "weekday"),
    startDate,
    endDate: str(d, "end_date"),
    shiftRule: str(d, "shift_rule") ?? "none",
    accountId: str(d, "account_id"),
    isActive: d.is_active !== false,
  };
}

export function parseIncomeRule(r: MirrorRecord): IncomeRule | null {
  return base(r, "pay_day");
}

export function parseExpenseRule(r: MirrorRecord): ExpenseRule | null {
  const b = base(r, "due_day");
  if (b === null) return null;

  return {
    ...b,
    categoryId: str(r.data, "category_id"),
    paymentMethod: str(r.data, "payment_method") ?? "transfer",
    cardId: str(r.data, "credit_card_id"),
    isVariable: r.data.is_variable === true,
    note: str(r.data, "note"),
  };
}

export function parsePlanned(r: MirrorRecord): PlannedRow | null {
  const d = r.data;
  const kind = str(d, "kind");
  const name = str(d, "name");
  const amount = str(d, "amount");
  const date = str(d, "planned_date");
  if (kind === null || name === null || amount === null || date === null)
    return null;

  return {
    id: r.id,
    kind,
    name,
    amount,
    date,
    categoryId: str(d, "category_id"),
    accountId: str(d, "account_id"),
    status: str(d, "status") ?? "planned",
  };
}

export function parseOverride(r: MirrorRecord): OverrideRow | null {
  const d = r.data;
  const sourceType = str(d, "source_type");
  const sourceId = str(d, "source_id");
  const date = str(d, "occurrence_date");
  if (sourceType === null || sourceId === null || date === null) return null;

  return {
    id: r.id,
    sourceType,
    sourceId,
    date,
    amount: str(d, "override_amount"),
    skipped: d.is_skipped === true,
  };
}

export function toSchedule(rule: RuleBase): Schedule {
  return {
    frequency: rule.frequency,
    dayOfMonth: rule.dayOfMonth,
    weekday: rule.weekday,
    startDate: rule.startDate,
    endDate: rule.endDate,
  };
}

/** rule id => overrides by occurrence date */
export function overridesByRule(
  records: MirrorRecord[],
  sourceType: "income" | "expense",
): Map<string, Map<string, OverrideInfo>> {
  const result = new Map<string, Map<string, OverrideInfo>>();
  for (const record of records) {
    const row = parseOverride(record);
    if (row === null || row.sourceType !== sourceType) continue;

    const inner = result.get(row.sourceId) ?? new Map<string, OverrideInfo>();
    inner.set(row.date, {
      id: row.id,
      amount: row.amount,
      skipped: row.skipped,
    });
    result.set(row.sourceId, inner);
  }

  return result;
}

/** rule id => occurrence dates already recorded as real transactions (including ones not synced yet) */
export function settledByRule(
  records: MirrorRecord[],
  field: "recurring_expense_id" | "income_source_id",
): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const record of records) {
    const ruleId = str(record.data, field);
    const date = str(record.data, "occurrence_date");
    if (ruleId === null || date === null) continue;

    const set = result.get(ruleId) ?? new Set<string>();
    set.add(date);
    result.set(ruleId, set);
  }

  return result;
}
