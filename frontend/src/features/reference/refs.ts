import type { MirrorRecord, Row } from "../../lib/sync/types";

export function str(row: Row, key: string): string | null {
  const value = row[key];

  return typeof value === "string" ? value : null;
}

export function int(row: Row, key: string): number | null {
  const value = row[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);

  return null;
}

export interface AccountRef {
  id: string;
  name: string;
  type: string;
}

export interface CategoryRef {
  id: string;
  name: string;
  kind: string;
  sortOrder: number;
}

export interface CardRef {
  id: string;
  name: string;
  bank: string;
  status: string;
  limit: string;
  statementDay: number;
  dueDay: number;
  payAccountId: string | null;
}

export function parseAccounts(records: MirrorRecord[]): AccountRef[] {
  return records
    .flatMap((r) => {
      const name = str(r.data, "name");
      if (name === null || r.data.is_active === false) return [];

      return [{ id: r.id, name, type: str(r.data, "type") ?? "other" }];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "th"));
}

export function parseCategories(records: MirrorRecord[]): CategoryRef[] {
  return records
    .flatMap((r) => {
      const name = str(r.data, "name");
      if (name === null || r.data.is_active === false) return [];

      return [
        {
          id: r.id,
          name,
          kind: str(r.data, "kind") ?? "expense",
          sortOrder: int(r.data, "sort_order") ?? 0,
        },
      ];
    })
    .sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th"),
    );
}

export function parseCards(records: MirrorRecord[]): CardRef[] {
  return records
    .flatMap((r) => {
      const name = str(r.data, "name");
      if (name === null) return [];

      return [
        {
          id: r.id,
          name,
          bank: str(r.data, "bank") ?? "",
          status: str(r.data, "status") ?? "active",
          limit: str(r.data, "credit_limit") ?? "0.00",
          statementDay: int(r.data, "statement_day") ?? 1,
          dueDay: int(r.data, "due_day") ?? 1,
          payAccountId: str(r.data, "pay_account_id"),
        },
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "th"));
}
