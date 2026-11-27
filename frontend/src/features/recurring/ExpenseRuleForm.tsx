import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { fieldErrors } from "../auth/authSchemas";
import type { AccountRef, CardRef, CategoryRef } from "../reference/refs";
import {
  expenseFormSchema,
  expenseInitial,
  PAYMENT_METHODS,
  type ExpenseFormValues,
} from "./forms";
import type { ExpenseRule } from "./rows";
import { ScheduleFields } from "./ScheduleFields";

interface Props {
  accounts: AccountRef[];
  categories: CategoryRef[];
  cards: CardRef[];
  initial: ExpenseRule | null;
  today: string;
  busy: boolean;
  onSubmit: (values: ExpenseFormValues) => Promise<void>;
  onCancel: () => void;
}

type TextKey =
  | "name"
  | "amount"
  | "category_id"
  | "payment_method"
  | "account_id"
  | "credit_card_id"
  | "note";

export function ExpenseRuleForm({
  accounts,
  categories,
  cards,
  initial,
  today,
  busy,
  onSubmit,
  onCancel,
}: Props) {
  const activeCards = cards.filter((c) => c.status === "active");
  const [values, setValues] = useState<ExpenseFormValues>(() =>
    expenseInitial(
      initial,
      accounts[0]?.id ?? "",
      activeCards[0]?.id ?? "",
      today,
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: TextKey) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const isCard = values.payment_method === "credit_card";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = expenseFormSchema.safeParse(values);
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
      aria-label={initial ? "แก้ไขรายจ่ายประจำ" : "เพิ่มรายจ่ายประจำ"}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold">
        {initial ? "แก้ไขรายจ่ายประจำ" : "เพิ่มรายจ่ายประจำ"}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อรายการ"
          value={values.name}
          onChange={set("name")}
          error={errors.name}
        />
        <TextField
          label="จำนวนเงิน / ยอดประมาณการ (บาท)"
          inputMode="decimal"
          value={values.amount}
          onChange={set("amount")}
          error={errors.amount}
        />
        <Select
          label="หมวดหมู่"
          value={values.category_id}
          onChange={set("category_id")}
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
        <ScheduleFields
          values={values}
          errors={errors}
          dayLabel="วันที่ครบกำหนด (1–31)"
          onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
        />
        <Select
          label="วิธีชำระเงิน"
          value={values.payment_method}
          onChange={set("payment_method")}
          error={errors.payment_method}
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
        {isCard ? (
          <Select
            label="บัตรเครดิต"
            value={values.credit_card_id}
            onChange={set("credit_card_id")}
            error={errors.credit_card_id}
          >
            <option value="">เลือกบัตร</option>
            {activeCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        ) : (
          <Select
            label="บัญชีที่ตัดชำระ"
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
        )}
        <TextField
          label="หมายเหตุ"
          value={values.note}
          onChange={set("note")}
          error={errors.note}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={values.is_variable}
          onChange={(e) =>
            setValues((v) => ({ ...v, is_variable: e.target.checked }))
          }
        />
        ยอดเปลี่ยนทุกเดือน (เช่น ค่าน้ำ ค่าไฟ) ใส่ยอดประมาณการ
        แล้วกรอกยอดจริงตอนบันทึกการจ่าย
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={values.is_active}
          onChange={(e) =>
            setValues((v) => ({ ...v, is_active: e.target.checked }))
          }
        />
        ใช้งานอยู่ (ปิดไว้จะไม่รวมในการพยากรณ์)
      </label>
      {isCard ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          รายการที่จ่ายผ่านบัตรจะเข้าบิลบัตร ไม่หักเงินสดจนกว่าจะชำระบิล
        </p>
      ) : null}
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
