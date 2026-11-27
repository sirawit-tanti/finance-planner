import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Money } from "../../components/ui/Money";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { createRecord, deleteRecord, updateRecord } from "../../lib/api/crud";
import { formatDate, todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { newId } from "../../lib/sync/id";
import { fieldErrors } from "../auth/authSchemas";
import {
  plannedBody,
  plannedFormSchema,
  plannedInitial,
  type PlannedFormValues,
} from "../recurring/forms";
import { parsePlanned, type PlannedRow } from "../recurring/rows";
import type { AccountRef, CategoryRef } from "../reference/refs";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import { useRestAction } from "../sync/useRestAction";

const PATH = "/api/planned-items";

interface Props {
  kind: "income" | "expense";
  accounts: AccountRef[];
  categories: CategoryRef[];
}

function PlannedForm({
  kind,
  accounts,
  categories,
  initial,
  today,
  busy,
  onSubmit,
  onCancel,
}: Props & {
  initial: PlannedRow | null;
  today: string;
  busy: boolean;
  onSubmit: (v: PlannedFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<PlannedFormValues>(() =>
    plannedInitial(initial, accounts[0]?.id ?? "", today),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set =
    (key: keyof PlannedFormValues) => (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = plannedFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }
    setErrors({});
    await onSubmit(parsed.data);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={initial ? "แก้ไขรายการล่วงหน้า" : "เพิ่มรายการล่วงหน้า"}
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อรายการล่วงหน้า"
          value={values.name}
          onChange={set("name")}
          error={errors.name}
        />
        <TextField
          label="จำนวนเงิน (บาท)"
          inputMode="decimal"
          value={values.amount}
          onChange={set("amount")}
          error={errors.amount}
        />
        <TextField
          label="วันที่คาดว่าจะเกิดขึ้น"
          type="date"
          value={values.planned_date}
          onChange={set("planned_date")}
          error={errors.planned_date}
        />
        <Select
          label="บัญชี"
          value={values.account_id}
          onChange={set("account_id")}
          error={errors.account_id}
        >
          <option value="">เลือกบัญชี</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select
          label="หมวดหมู่ (ไม่บังคับ)"
          value={values.category_id}
          onChange={set("category_id")}
        >
          <option value="">ไม่ระบุ</option>
          {categories
            .filter((c) => c.kind === kind)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </Select>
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

/** One-off items planned for a future date (a bonus, an annual insurance bill). They enter the forecast until they happen. */
export function PlannedSection({ kind, accounts, categories }: Props) {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const mirror = useMirror("planned_items");
  const { busy, error, run } = useRestAction();
  const today = todayBangkok();
  const [editing, setEditing] = useState<"new" | PlannedRow | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const title =
    kind === "income" ? "รายรับพิเศษที่วางแผนไว้" : "รายจ่ายล่วงหน้า";

  const rows = useMemo(
    () =>
      mirror.records
        .flatMap((r) => {
          const row = parsePlanned(r);

          return row !== null && row.kind === kind && row.status === "planned"
            ? [row]
            : [];
        })
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    [mirror.records, kind],
  );

  async function save(values: PlannedFormValues) {
    const target = editing !== null && editing !== "new" ? editing : null;
    const body = plannedBody(kind, values);
    const ok = await run(() =>
      target ? updateRecord(PATH, target.id, body) : createRecord(PATH, body),
    );
    if (ok) setEditing(null);
  }

  async function realize(item: PlannedRow) {
    if (
      !window.confirm(
        `บันทึกว่า "${item.name}" เกิดขึ้นแล้วใช่หรือไม่? ระบบจะสร้างรายการจริงและเอารายการล่วงหน้านี้ออกจากการพยากรณ์`,
      )
    )
      return;
    setLocalError(null);

    const ok = await run(() =>
      updateRecord(
        PATH,
        item.id,
        plannedBody(kind, plannedInitial(item, "", today), "done"),
      ),
    );
    if (!ok || engine === null || item.accountId === null) return;

    try {
      await engine.enqueue({
        entity: "transactions",
        action: "create",
        entityId: newId(),
        payload: {
          type: kind,
          txn_date: item.date <= today ? item.date : today,
          name: item.name,
          amount: item.amount,
          category_id: item.categoryId,
          note: null,
          payment_method: "transfer",
          account_id: item.accountId,
          credit_card_id: null,
        },
      });
    } catch (e) {
      setLocalError(
        e instanceof Error
          ? e.message
          : "สร้างรายการจริงไม่สำเร็จ กรุณาเพิ่มเองที่เมนูรายการ",
      );
    }
  }

  function remove(item: PlannedRow) {
    if (!window.confirm(`ลบ "${item.name}" ใช่หรือไม่?`)) return;

    void run(() => deleteRecord(PATH, item.id));
  }

  return (
    <Card
      title={title}
      action={
        editing === null && accounts.length > 0 ? (
          <Button
            variant="secondary"
            className="gap-1"
            onClick={() => setEditing("new")}
            disabled={!online}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่ม
          </Button>
        ) : null
      }
    >
      <div className="space-y-3">
        {editing !== null ? (
          <PlannedForm
            key={editing === "new" ? "new" : editing.id}
            kind={kind}
            accounts={accounts}
            categories={categories}
            initial={editing === "new" ? null : editing}
            today={today}
            busy={busy}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        ) : null}
        {(error ?? localError) ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {error ?? localError}
          </p>
        ) : null}
        {!online ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ การเพิ่ม แก้ไข
            และลบรายการล่วงหน้าต้องเชื่อมต่ออินเทอร์เน็ต
          </p>
        ) : null}
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ยังไม่มีรายการ
          </p>
        ) : (
          <ul
            aria-label={title}
            className="divide-y divide-slate-100 dark:divide-slate-800"
          >
            {rows.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{item.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatDate(item.date)}
                    {item.date < today
                      ? " · เลยวันที่คาดไว้แล้ว นับเป็นรายการที่ต้องเกิดทันที"
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Money value={item.amount} className="mr-2 font-semibold" />
                  <Button
                    variant="secondary"
                    className="px-2 py-1"
                    aria-label={`เกิดขึ้นแล้ว ${item.name}`}
                    disabled={!online || busy}
                    onClick={() => void realize(item)}
                  >
                    เกิดขึ้นแล้ว
                  </Button>
                  <button
                    type="button"
                    aria-label={`แก้ไข ${item.name}`}
                    disabled={!online || busy}
                    onClick={() => setEditing(item)}
                    className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`ลบ ${item.name}`}
                    disabled={!online || busy}
                    onClick={() => remove(item)}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
