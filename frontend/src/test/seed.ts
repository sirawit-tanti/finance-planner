import type { LocalStore } from "../lib/sync/localStore";
import type { Row } from "../lib/sync/types";

export interface SeedRow {
  entity: string;
  id: string;
  data: Row;
}

/** Puts rows into the local mirror as if the server had sent them (version 1, not dirty). */
export async function seedMirror(
  store: LocalStore,
  rows: SeedRow[],
): Promise<void> {
  let seq = 0;
  await store.applyPull(
    rows.map((r) => ({
      entity: r.entity,
      id: r.id,
      version: 1,
      server_seq: ++seq,
      deleted: false,
      data: { id: r.id, version: 1, deleted_at: null, ...r.data },
    })),
    { cursor: seq, dataVersion: 1, settings: null, serverTime: "t" },
  );
}

export const REFERENCE_ROWS: SeedRow[] = [
  {
    entity: "accounts",
    id: "a1",
    data: {
      name: "บัญชีหลัก",
      type: "savings",
      opening_balance: "10000.00",
      is_active: true,
    },
  },
  {
    entity: "categories",
    id: "c-food",
    data: { name: "อาหาร", kind: "expense", sort_order: 1, is_active: true },
  },
  {
    entity: "categories",
    id: "c-travel",
    data: { name: "เดินทาง", kind: "expense", sort_order: 2, is_active: true },
  },
  {
    entity: "credit_cards",
    id: "k1",
    data: {
      name: "บัตร A",
      bank: "KBank",
      status: "active",
      credit_limit: "50000.00",
      statement_day: 5,
      due_day: 25,
      pay_account_id: "a1",
    },
  },
];

export function txRow(id: string, over: Row = {}): SeedRow {
  return {
    entity: "transactions",
    id,
    data: {
      type: "expense",
      txn_date: "2026-11-10",
      name: "ข้าวมันไก่",
      amount: "60.00",
      payment_method: "cash",
      account_id: "a1",
      category_id: null,
      note: null,
      credit_card_id: null,
      installment_plan_id: null,
      recurring_expense_id: null,
      income_source_id: null,
      ...over,
    },
  };
}
