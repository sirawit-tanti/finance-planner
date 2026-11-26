import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { toFormErrors } from "../../lib/api/errors";
import { todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { fieldErrors } from "../auth/authSchemas";
import { useSync } from "../sync/syncContext";
import { createAccount } from "./api";
import { ACCOUNT_TYPES, accountBody, accountFormSchema } from "./forms";

/** Creates an account on the server (online only), then syncs so it appears in the local mirror. */
export function AccountQuickCreate() {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const [values, setValues] = useState({
    name: "",
    type: "savings",
    opening_balance: "0",
    opening_date: todayBangkok(),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = accountFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await createAccount(accountBody(parsed.data));
      await engine?.syncNow();
      setValues((v) => ({ ...v, name: "" }));
    } catch (error) {
      const result = toFormErrors(error);
      setErrors(result.fields);
      setFormError(result.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="สร้างบัญชี"
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold">สร้างบัญชี</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        ต้องมีบัญชีอย่างน้อย 1 บัญชีก่อนบันทึกรายการ ยอดตั้งต้นคือเงินที่มีอยู่
        ณ วันที่เริ่มนับ
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อบัญชี"
          value={values.name}
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          error={errors.name}
        />
        <Select
          label="ประเภทบัญชี"
          value={values.type}
          onChange={(e) => setValues((v) => ({ ...v, type: e.target.value }))}
          error={errors.type}
        >
          {ACCOUNT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <TextField
          label="ยอดตั้งต้น (บาท)"
          inputMode="decimal"
          value={values.opening_balance}
          onChange={(e) =>
            setValues((v) => ({ ...v, opening_balance: e.target.value }))
          }
          error={errors.opening_balance}
        />
        <TextField
          label="วันที่เริ่มนับ"
          type="date"
          value={values.opening_date}
          onChange={(e) =>
            setValues((v) => ({ ...v, opening_date: e.target.value }))
          }
          error={errors.opening_date}
        />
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
          ออฟไลน์อยู่ การสร้างบัญชีต้องเชื่อมต่ออินเทอร์เน็ต
        </p>
      ) : null}
      <Button type="submit" loading={submitting} disabled={!online}>
        สร้างบัญชี
      </Button>
    </form>
  );
}
