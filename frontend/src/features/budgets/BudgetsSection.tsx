import {
  CircleCheck,
  CircleX,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Money } from "../../components/ui/Money";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { createRecord, deleteRecord, updateRecord } from "../../lib/api/crud";
import { todayBangkok } from "../../lib/format/date";
import { isMoneyInput, normalizeMoneyInput } from "../../lib/format/moneyInput";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import type { CategoryRef } from "../reference/refs";
import { useMirror } from "../sync/useMirror";
import { useRestAction } from "../sync/useRestAction";
import { parseTxRow } from "../transactions/schemas";
import {
  buildBudgetStatus,
  parseBudget,
  type BudgetLevel,
  type BudgetRow,
} from "./budgetStatus";

const PATH = "/api/budgets";
const LEVEL = {
  ok: {
    label: "อยู่ในงบ",
    Icon: CircleCheck,
    classes:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    bar: "bg-teal-600 dark:bg-teal-400",
  },
  warn: {
    label: "ใกล้เต็มงบ",
    Icon: TriangleAlert,
    classes: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  over: {
    label: "เกินงบ",
    Icon: CircleX,
    classes: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
    bar: "bg-red-600",
  },
} satisfies Record<
  BudgetLevel,
  { label: string; Icon: typeof CircleCheck; classes: string; bar: string }
>;

interface FormState {
  category_id: string;
  scope: "default" | "month";
  amount: string;
  warn_percent: string;
}

function BudgetForm({
  categories,
  month,
  initial,
  busy,
  onSubmit,
  onCancel,
}: {
  categories: CategoryRef[];
  month: string;
  initial: BudgetRow | null;
  busy: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<FormState>({
    category_id: initial?.categoryId ?? "",
    scope: initial?.month ? "month" : "default",
    amount: initial?.amount ?? "",
    warn_percent: String(initial?.warnPercent ?? 80),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (values.category_id === "") next.category_id = "กรุณาเลือกหมวดหมู่";
    if (!isMoneyInput(values.amount))
      next.amount = "กรอกจำนวนเงินไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง";
    if (
      !/^\d{1,3}$/.test(values.warn_percent) ||
      Number(values.warn_percent) < 1 ||
      Number(values.warn_percent) > 100
    )
      next.warn_percent = "ต้องเป็นเลข 1–100";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    await onSubmit({
      category_id: values.category_id,
      month: values.scope === "month" ? `${initial?.month ?? month}-01` : null,
      amount: normalizeMoneyInput(values.amount),
      warn_percent: Number(values.warn_percent),
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={initial ? "แก้ไขงบประมาณ" : "เพิ่มงบประมาณ"}
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="หมวดหมู่"
          value={values.category_id}
          disabled={initial !== null}
          onChange={(e) =>
            setValues((v) => ({ ...v, category_id: e.target.value }))
          }
          error={errors.category_id}
        >
          <option value="">เลือกหมวดหมู่</option>
          {categories
            .filter((c) => c.kind === "expense")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </Select>
        <Select
          label="ใช้กับ"
          value={values.scope}
          disabled={initial !== null}
          onChange={(e) =>
            setValues((v) => ({
              ...v,
              scope: e.target.value === "month" ? "month" : "default",
            }))
          }
        >
          <option value="default">ทุกเดือน (งบมาตรฐาน)</option>
          <option value="month">เฉพาะเดือนที่เลือกด้านบน</option>
        </Select>
        <TextField
          label="งบประมาณ (บาท)"
          inputMode="decimal"
          value={values.amount}
          onChange={(e) => setValues((v) => ({ ...v, amount: e.target.value }))}
          error={errors.amount}
        />
        <TextField
          label="เตือนเมื่อใช้ถึง (%)"
          inputMode="numeric"
          value={values.warn_percent}
          onChange={(e) =>
            setValues((v) => ({ ...v, warn_percent: e.target.value }))
          }
          error={errors.warn_percent}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={busy}>
          บันทึก
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}

/** Monthly budgets by category, worked out from the local mirror (so it works offline and counts unsynced entries). */
export function BudgetsSection({ categories }: { categories: CategoryRef[] }) {
  const online = useOnlineStatus();
  const budgetsMirror = useMirror("budgets");
  const txMirror = useMirror("transactions");
  const { busy, error, run } = useRestAction();
  const [month, setMonth] = useState(() => todayBangkok().slice(0, 7));
  const [editing, setEditing] = useState<"new" | BudgetRow | null>(null);

  const items = useMemo(() => {
    const budgets = budgetsMirror.records.flatMap((r) => {
      const b = parseBudget(r);

      return b ? [b] : [];
    });
    const transactions = txMirror.records.flatMap((r) => {
      const t = parseTxRow(r.data);

      return t ? [t] : [];
    });

    return buildBudgetStatus(budgets, transactions, month);
  }, [budgetsMirror.records, txMirror.records, month]);

  const categoryName = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );
  const alerts = items.filter((i) => i.level !== "ok").length;

  async function save(body: Record<string, unknown>) {
    const target = editing !== null && editing !== "new" ? editing : null;
    const ok = await run(() =>
      target ? updateRecord(PATH, target.id, body) : createRecord(PATH, body),
    );
    if (ok) setEditing(null);
  }

  function remove(item: BudgetRow) {
    if (!window.confirm("ลบงบประมาณนี้ใช่หรือไม่?")) return;

    void run(() => deleteRecord(PATH, item.id));
  }

  return (
    <Card
      title="งบประมาณรายเดือน"
      action={
        editing === null ? (
          <Button
            variant="secondary"
            className="gap-1"
            onClick={() => setEditing("new")}
            disabled={!online}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มงบ
          </Button>
        ) : null
      }
    >
      <div className="space-y-3">
        <TextField
          label="เดือนที่ดู"
          type="month"
          value={month}
          onChange={(e) => e.target.value !== "" && setMonth(e.target.value)}
        />
        {alerts > 0 ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            มี {alerts} หมวดที่ใกล้เต็มหรือเกินงบในเดือนนี้
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}
        {!online ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ การเพิ่ม แก้ไข และลบงบต้องเชื่อมต่ออินเทอร์เน็ต
            ส่วนยอดใช้จริงยังคำนวณให้ได้
          </p>
        ) : null}

        {editing !== null ? (
          <BudgetForm
            key={editing === "new" ? "new" : editing.id}
            categories={categories}
            month={month}
            initial={editing === "new" ? null : editing}
            busy={busy}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        ) : null}

        {items.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ยังไม่มีงบประมาณสำหรับเดือนนี้
          </p>
        ) : (
          <ul aria-label="งบประมาณ" className="space-y-4">
            {items.map((item) => {
              const level = LEVEL[item.level];

              return (
                <li key={item.budget.id} className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">
                      {categoryName.get(item.budget.categoryId) ??
                        "หมวดที่ไม่พบ"}
                      {item.budget.month === null ? (
                        <span className="ml-1 text-xs font-normal text-slate-500">
                          (ทุกเดือน)
                        </span>
                      ) : null}
                    </p>
                    <span className="flex items-center gap-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${level.classes}`}
                      >
                        <level.Icon
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        {level.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`แก้ไขงบ ${categoryName.get(item.budget.categoryId) ?? ""}`}
                        disabled={!online || busy}
                        onClick={() => setEditing(item.budget)}
                        className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`ลบงบ ${categoryName.get(item.budget.categoryId) ?? ""}`}
                        disabled={!online || busy}
                        onClick={() => remove(item.budget)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`การใช้งบ ${categoryName.get(item.budget.categoryId) ?? ""}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, Number(item.percent ?? 0))}
                    className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  >
                    <div
                      className={`h-full ${level.bar}`}
                      style={{
                        width: `${Math.min(100, Number(item.percent ?? 0))}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ใช้ไป <Money value={item.spent} /> จากงบ{" "}
                    <Money value={item.budget.amount} />
                    {item.percent !== null ? ` (${item.percent}%)` : ""} ·
                    คงเหลือ <Money value={item.remaining} signed />
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
