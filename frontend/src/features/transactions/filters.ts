import type { TxRow } from "./schemas";

export interface TxFilters {
  /** "" or a calendar month "2026-11" */
  month: string;
  categoryId: string;
  method: string;
  type: string;
}

export const NO_FILTERS: TxFilters = {
  month: "",
  categoryId: "",
  method: "",
  type: "",
};

export function hasFilters(filters: TxFilters): boolean {
  return (
    filters.month !== "" ||
    filters.categoryId !== "" ||
    filters.method !== "" ||
    filters.type !== ""
  );
}

/** Filters, then newest first (same day: by name, so the order never jumps around). */
export function filterTransactions(rows: TxRow[], filters: TxFilters): TxRow[] {
  return rows
    .filter((row) => {
      if (filters.month !== "" && !row.txn_date.startsWith(filters.month))
        return false;
      if (filters.categoryId !== "" && row.category_id !== filters.categoryId)
        return false;
      if (filters.method !== "" && row.payment_method !== filters.method)
        return false;
      if (filters.type !== "" && row.type !== filters.type) return false;

      return true;
    })
    .sort((a, b) =>
      a.txn_date === b.txn_date
        ? a.name.localeCompare(b.name, "th")
        : a.txn_date < b.txn_date
          ? 1
          : -1,
    );
}
