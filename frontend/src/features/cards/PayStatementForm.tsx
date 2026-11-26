import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { moneyCmp } from "../../lib/money/exact";
import { fieldErrors } from "../auth/authSchemas";
import type { AccountRef } from "../reference/refs";
import { payFormSchema, type PayValues } from "./payValidation";

interface Props {
  outstanding: string;
  minPayment: string;
  accounts: AccountRef[];
  defaultAccountId: string | null;
  today: string;
  onSubmit: (values: PayValues) => Promise<void>;
  onCancel: () => void;
}

export function PayStatementForm({
  outstanding,
  minPayment,
  accounts,
  defaultAccountId,
  today,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<PayValues>({
    account_id: defaultAccountId ?? accounts[0]?.id ?? "",
    payment_date: today,
    amount: "",
    note: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const set = (key: keyof PayValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const canMinimum =
    moneyCmp(minPayment, "0") > 0 && moneyCmp(minPayment, outstanding) < 0;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = payFormSchema(outstanding, today).safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setFormError(null);

      return;
    }

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="ชำระบิล"
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="บัญชีที่ใช้ชำระ"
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
        <TextField
          label="วันที่ชำระ"
          type="date"
          max={today}
          value={values.payment_date}
          onChange={set("payment_date")}
          error={errors.payment_date}
        />
        <TextField
          label="จำนวนเงิน (บาท)"
          inputMode="decimal"
          value={values.amount}
          onChange={set("amount")}
          error={errors.amount}
        />
        <TextField
          label="หมายเหตุ"
          value={values.note}
          onChange={set("note")}
          error={errors.note}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => setValues((v) => ({ ...v, amount: outstanding }))}
        >
          จ่ายเต็มจำนวน
        </Button>
        {canMinimum ? (
          <Button
            variant="secondary"
            onClick={() => setValues((v) => ({ ...v, amount: minPayment }))}
          >
            จ่ายขั้นต่ำ
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        ลงวันที่ชำระได้ไม่เกินวันตัดรอบถัดไป ถ้าเกิน Server จะแจ้งให้ตรวจสอบ
      </p>
      {formError ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {formError}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" loading={submitting}>
          บันทึกการชำระ
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}
