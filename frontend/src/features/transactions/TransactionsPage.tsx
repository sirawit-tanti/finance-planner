import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { formatDate } from "../../lib/format/date";
import { newId } from "../../lib/sync/id";
import { AccountQuickCreate } from "../reference/AccountQuickCreate";
import { useReference } from "../reference/useReference";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import { buildTxPayload } from "./buildPayload";
import {
  filterTransactions,
  hasFilters,
  NO_FILTERS,
  type TxFilters,
} from "./filters";
import {
  isInflow,
  METHOD_LABEL,
  parseTxRow,
  TX_TYPES,
  TYPE_LABEL,
  type TxFormValues,
  type TxRow,
} from "./schemas";
import { TransactionForm } from "./TransactionForm";
import { todayBangkok } from "../../lib/format/date";

export default function TransactionsPage() {
  const { engine } = useSync();
  const reference = useReference();
  const mirror = useMirror("transactions");
  const today = todayBangkok();
  const [filters, setFilters] = useState<TxFilters>(NO_FILTERS);
  const [editing, setEditing] = useState<"new" | TxRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { rows, dirtyIds } = useMemo(() => {
    const parsed: TxRow[] = [];
    const dirty = new Set<string>();
    for (const record of mirror.records) {
      const row = parseTxRow(record.data);
      if (row === null) continue;
      parsed.push(row);
      if (record.dirty) dirty.add(row.id);
    }

    return { rows: parsed, dirtyIds: dirty };
  }, [mirror.records]);

  const visible = useMemo(
    () => filterTransactions(rows, filters),
    [rows, filters],
  );
  const categoryName = useMemo(
    () => new Map(reference.categories.map((c) => [c.id, c.name])),
    [reference.categories],
  );
  const accountName = useMemo(
    () => new Map(reference.accounts.map((a) => [a.id, a.name])),
    [reference.accounts],
  );
  const cardName = useMemo(
    () => new Map(reference.cards.map((c) => [c.id, c.name])),
    [reference.cards],
  );

  async function save(values: TxFormValues) {
    if (engine === null)
      throw new Error(
        "ยังเปิดที่เก็บข้อมูลในเครื่องไม่เสร็จ กรุณารอสักครู่แล้วลองใหม่",
      );

    const payload = buildTxPayload(values);
    if (editing !== null && editing !== "new") {
      await engine.enqueue({
        entity: "transactions",
        action: "update",
        entityId: editing.id,
        payload,
      });
    } else {
      await engine.enqueue({
        entity: "transactions",
        action: "create",
        entityId: newId(),
        payload,
      });
    }
    setEditing(null);
  }

  async function remove(row: TxRow) {
    if (
      engine === null ||
      !window.confirm(`ลบรายการ "${row.name}" ใช่หรือไม่?`)
    )
      return;

    setError(null);
    try {
      await engine.enqueue({
        entity: "transactions",
        action: "delete",
        entityId: row.id,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    }
  }

  const set = (key: keyof TxFilters) => (e: { target: { value: string } }) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));
  const loaded = mirror.loaded && reference.loaded;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">รายการรับ-จ่าย</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            บันทึกได้แม้ออฟไลน์ ระบบจะซิงค์ให้เมื่อกลับมาออนไลน์
          </p>
        </div>
        {editing === null && reference.accounts.length > 0 ? (
          <Button className="gap-2" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มรายการ
          </Button>
        ) : null}
      </header>

      {!loaded ? <p>กำลังโหลดข้อมูล...</p> : null}

      {loaded && reference.accounts.length === 0 ? (
        <AccountQuickCreate />
      ) : null}

      {editing !== null && reference.accounts.length > 0 ? (
        <TransactionForm
          key={editing === "new" ? "new" : editing.id}
          accounts={reference.accounts}
          categories={reference.categories}
          cards={reference.cards}
          initial={editing === "new" ? null : editing}
          today={today}
          onSubmit={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      {loaded && reference.accounts.length > 0 ? (
        <>
          <div
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            role="group"
            aria-label="ตัวกรอง"
          >
            <TextField
              label="เดือน"
              type="month"
              value={filters.month}
              onChange={set("month")}
            />
            <Select
              label="กรองหมวดหมู่"
              value={filters.categoryId}
              onChange={set("categoryId")}
            >
              <option value="">ทั้งหมด</option>
              {reference.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="กรองวิธีชำระ"
              value={filters.method}
              onChange={set("method")}
            >
              <option value="">ทั้งหมด</option>
              {Object.entries(METHOD_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              label="กรองประเภท"
              value={filters.type}
              onChange={set("type")}
            >
              <option value="">ทั้งหมด</option>
              {TX_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </div>
          {hasFilters(filters) ? (
            <Button variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
              ล้างตัวกรอง
            </Button>
          ) : null}

          <p className="text-sm text-slate-500 dark:text-slate-400">
            {visible.length} รายการ
          </p>

          {visible.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {rows.length === 0
                ? 'ยังไม่มีรายการ กด "เพิ่มรายการ" เพื่อเริ่มบันทึก'
                : "ไม่พบรายการตามตัวกรอง"}
            </p>
          ) : (
            <ul
              aria-label="รายการ"
              className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900"
            >
              {visible.map((row) => {
                const isInstallmentPurchase = row.installment_plan_id !== null;
                const inflow = isInflow(row.type);
                const source = row.credit_card_id
                  ? cardName.get(row.credit_card_id)
                  : row.account_id
                    ? accountName.get(row.account_id)
                    : null;

                return (
                  <li
                    key={row.id}
                    className="flex items-start justify-between gap-3 p-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-medium">{row.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(row.txn_date)} · {TYPE_LABEL[row.type]}
                        {row.category_id && categoryName.get(row.category_id)
                          ? ` · ${categoryName.get(row.category_id)}`
                          : ""}
                        {row.payment_method
                          ? ` · ${METHOD_LABEL[row.payment_method] ?? row.payment_method}`
                          : ""}
                        {source ? ` · ${source}` : ""}
                      </p>
                      <div className="flex flex-wrap gap-1 text-xs">
                        {dirtyIds.has(row.id) ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            รอซิงค์
                          </span>
                        ) : null}
                        {isInstallmentPurchase ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                            ซื้อแบบผ่อน (แก้ที่เมนูผ่อนชำระ)
                          </span>
                        ) : null}
                        {row.recurring_expense_id || row.income_source_id ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                            จากรายการประจำ
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <p
                        className={`mr-2 text-right font-semibold ${inflow ? "text-teal-700 dark:text-teal-300" : ""}`}
                      >
                        {inflow ? "+" : "−"}
                        <Money value={row.amount} />
                      </p>
                      {!isInstallmentPurchase ? (
                        <>
                          <button
                            type="button"
                            aria-label={`แก้ไข ${row.name}`}
                            onClick={() => setEditing(row)}
                            className="rounded-lg p-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`ลบ ${row.name}`}
                            onClick={() => void remove(row)}
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600 dark:text-red-400 dark:hover:bg-red-950"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : null}
    </div>
  );
}
