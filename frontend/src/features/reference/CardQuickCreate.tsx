import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { toFormErrors } from "../../lib/api/errors";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { fieldErrors } from "../auth/authSchemas";
import { useSync } from "../sync/syncContext";
import { createCard } from "./api";
import { cardBody, cardFormSchema } from "./forms";
import type { AccountRef } from "./refs";

/** Adds a credit card on the server (online only), then syncs so it appears in the local mirror. */
export function CardQuickCreate({ accounts }: { accounts: AccountRef[] }) {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const [values, setValues] = useState({
    name: "",
    bank: "",
    credit_limit: "0",
    statement_day: "",
    due_day: "",
    pay_account_id: accounts[0]?.id ?? "",
    opening_balance: "0",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = cardFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await createCard(cardBody(parsed.data));
      await engine?.syncNow();
      setValues((v) => ({
        ...v,
        name: "",
        bank: "",
        statement_day: "",
        due_day: "",
      }));
    } catch (error) {
      const result = toFormErrors(error);
      setErrors(result.fields);
      setFormError(result.message);
    } finally {
      setSubmitting(false);
    }
  }

  const set =
    (key: keyof typeof values) => (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="เพิ่มบัตรเครดิต"
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold">เพิ่มบัตรเครดิต</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อบัตร"
          value={values.name}
          onChange={set("name")}
          error={errors.name}
        />
        <TextField
          label="ธนาคาร"
          value={values.bank}
          onChange={set("bank")}
          error={errors.bank}
        />
        <TextField
          label="วงเงิน (บาท)"
          inputMode="decimal"
          value={values.credit_limit}
          onChange={set("credit_limit")}
          error={errors.credit_limit}
        />
        <TextField
          label="ยอดค้างยกมา (บาท)"
          inputMode="decimal"
          value={values.opening_balance}
          onChange={set("opening_balance")}
          error={errors.opening_balance}
          hint="ยอดที่ค้างอยู่ตอนเริ่มใช้แอป"
        />
        <TextField
          label="วันตัดรอบบัญชี (1–31)"
          inputMode="numeric"
          value={values.statement_day}
          onChange={set("statement_day")}
          error={errors.statement_day}
        />
        <TextField
          label="วันครบกำหนดชำระ (1–31)"
          inputMode="numeric"
          value={values.due_day}
          onChange={set("due_day")}
          error={errors.due_day}
        />
        <Select
          label="บัญชีที่ใช้ตัดชำระ"
          value={values.pay_account_id}
          onChange={set("pay_account_id")}
        >
          <option value="">ไม่ระบุ</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </div>
      {formError ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {formError}
        </p>
      ) : null}
      {!online ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          ออฟไลน์อยู่ การเพิ่มบัตรต้องเชื่อมต่ออินเทอร์เน็ต
        </p>
      ) : null}
      <Button type="submit" loading={submitting} disabled={!online}>
        เพิ่มบัตร
      </Button>
    </form>
  );
}
