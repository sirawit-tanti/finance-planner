import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { toFormErrors } from "../../lib/api/errors";
import { fieldErrors } from "../auth/authSchemas";
import { billFormSchema } from "../reference/forms";

interface Props {
  initial: { interest: string; fees: string; minPayment: string };
  online: boolean;
  onSubmit: (values: {
    interest_charged: string;
    fees_charged: string;
    min_payment: string;
  }) => Promise<void>;
  onCancel: () => void;
}

/** Interest, fees and the minimum payment are copied from the bank's bill: the app never works them out. */
export function StatementBillForm({
  initial,
  online,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState({
    interest_charged: initial.interest,
    fees_charged: initial.fees,
    min_payment: initial.minPayment,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const set =
    (key: keyof typeof values) => (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = billFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      const result = toFormErrors(error);
      setErrors(result.fields);
      setFormError(
        result.message ??
          (error instanceof Error ? error.message : "บันทึกไม่สำเร็จ"),
      );
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="ยอดจากใบแจ้งหนี้"
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="ดอกเบี้ย (บาท)"
          inputMode="decimal"
          value={values.interest_charged}
          onChange={set("interest_charged")}
          error={errors.interest_charged}
        />
        <TextField
          label="ค่าธรรมเนียม (บาท)"
          inputMode="decimal"
          value={values.fees_charged}
          onChange={set("fees_charged")}
          error={errors.fees_charged}
        />
        <TextField
          label="ยอดชำระขั้นต่ำ (บาท)"
          inputMode="decimal"
          value={values.min_payment}
          onChange={set("min_payment")}
          error={errors.min_payment}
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
          ออฟไลน์อยู่ การบันทึกยอดจากใบแจ้งหนี้ต้องเชื่อมต่ออินเทอร์เน็ต
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" loading={submitting} disabled={!online}>
          บันทึก
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}
