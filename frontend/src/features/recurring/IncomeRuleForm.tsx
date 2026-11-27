import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { fieldErrors } from "../auth/authSchemas";
import type { AccountRef } from "../reference/refs";
import {
  incomeFormSchema,
  incomeInitial,
  type IncomeFormValues,
} from "./forms";
import type { IncomeRule } from "./rows";
import { ScheduleFields } from "./ScheduleFields";

interface Props {
  accounts: AccountRef[];
  initial: IncomeRule | null;
  today: string;
  busy: boolean;
  onSubmit: (values: IncomeFormValues) => Promise<void>;
  onCancel: () => void;
}

export function IncomeRuleForm({
  accounts,
  initial,
  today,
  busy,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<IncomeFormValues>(() =>
    incomeInitial(initial, accounts[0]?.id ?? "", today),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set =
    (key: "name" | "amount" | "account_id") =>
    (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = incomeFormSchema.safeParse(values);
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
      aria-label={initial ? "แก้ไขรายรับประจำ" : "เพิ่มรายรับประจำ"}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold">
        {initial ? "แก้ไขรายรับประจำ" : "เพิ่มรายรับประจำ"}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อรายรับ"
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
          hint="รายรับที่ไม่เท่ากันทุกเดือน ใส่ยอดปกติ แล้วใช้ปุ่ม “ปรับรอบนี้” เฉพาะรอบ"
        />
        <ScheduleFields
          values={values}
          errors={errors}
          dayLabel="วันที่ได้รับเงิน (1–31)"
          onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
        />
        <Select
          label="บัญชีที่รับเงิน"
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
      </div>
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
