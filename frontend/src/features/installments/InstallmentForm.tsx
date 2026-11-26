import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { fieldErrors } from "../auth/authSchemas";
import type { AccountRef, CardRef, CategoryRef } from "../reference/refs";
import {
  addOneMonth,
  FEE_MODES,
  FREQUENCIES,
  FUNDING,
  installmentFormSchema,
  METHODS,
  RATE_HINT,
  type InstallmentFormValues,
} from "./schemas";

interface Props {
  accounts: AccountRef[];
  categories: CategoryRef[];
  cards: CardRef[];
  today: string;
  submitLabel: string;
  /** the submit button is disabled with this explanation (e.g. offline) */
  blockedReason?: string | null;
  onSubmit: (values: InstallmentFormValues) => Promise<void>;
  /** called on every edit, so a stale result can be cleared */
  onChange?: () => void;
}

function initialValues(
  accounts: AccountRef[],
  cards: CardRef[],
  today: string,
): InstallmentFormValues {
  const card = cards.find((c) => c.status === "active")?.id ?? "";
  const account = accounts[0]?.id ?? "";

  return {
    name: "",
    note: "",
    category_id: "",
    interest_method: "zero",
    annual_rate_percent: "",
    price: "",
    down_payment: "0",
    term_count: "12",
    frequency: "monthly",
    start_date: today,
    first_due_date: addOneMonth(today),
    fee_amount: "0",
    fee_mode: "none",
    funding_type: account ? "account" : "credit_card",
    credit_card_id: card,
    account_id: account,
  };
}

export function InstallmentForm({
  accounts,
  categories,
  cards,
  today,
  submitLabel,
  blockedReason = null,
  onSubmit,
  onChange,
}: Props) {
  const [values, setValues] = useState<InstallmentFormValues>(() =>
    initialValues(accounts, cards, today),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const activeCards = cards.filter((c) => c.status === "active");
  const isCard = values.funding_type === "credit_card";

  const set =
    (key: keyof InstallmentFormValues) =>
    (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      onChange?.();
    };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = installmentFormSchema.safeParse(values);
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
      setFormError(
        error instanceof Error ? error.message : "ทำรายการไม่สำเร็จ",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="เงื่อนไขการผ่อน"
      className="space-y-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อสินค้า / รายการ"
          value={values.name}
          onChange={set("name")}
          error={errors.name}
        />
        <TextField
          label="ราคาสินค้า (บาท)"
          inputMode="decimal"
          value={values.price}
          onChange={set("price")}
          error={errors.price}
        />
        <TextField
          label="เงินดาวน์ (บาท)"
          inputMode="decimal"
          value={values.down_payment}
          onChange={set("down_payment")}
          error={errors.down_payment}
          hint="จ่ายแยกเอง ระบบไม่สร้างรายการให้ (บันทึกที่เมนูรายการ)"
        />
        <TextField
          label="จำนวนงวด"
          inputMode="numeric"
          value={values.term_count}
          onChange={set("term_count")}
          error={errors.term_count}
        />
        <Select
          label="รูปแบบดอกเบี้ย"
          value={values.interest_method}
          onChange={set("interest_method")}
          error={errors.interest_method}
        >
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
        {values.interest_method !== "zero" ? (
          <TextField
            label="อัตราดอกเบี้ยต่อปี (%)"
            inputMode="decimal"
            value={values.annual_rate_percent}
            onChange={set("annual_rate_percent")}
            error={errors.annual_rate_percent}
            hint={RATE_HINT[values.interest_method]}
          />
        ) : null}
        <Select
          label="ความถี่ในการชำระ"
          value={values.frequency}
          onChange={set("frequency")}
          error={errors.frequency}
        >
          {FREQUENCIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
        <TextField
          label="วันที่เริ่มผ่อน"
          type="date"
          value={values.start_date}
          onChange={set("start_date")}
          error={errors.start_date}
        />
        <TextField
          label="วันชำระงวดแรก"
          type="date"
          value={values.first_due_date}
          onChange={set("first_due_date")}
          error={errors.first_due_date}
          hint="งวดถัดไปนับจากวันนี้ ถ้าเป็นวันที่ 29–31 จะเลื่อนเป็นวันสุดท้ายของเดือนที่สั้นกว่า"
        />
        <TextField
          label="ค่าธรรมเนียม (บาท)"
          inputMode="decimal"
          value={values.fee_amount}
          onChange={set("fee_amount")}
          error={errors.fee_amount}
        />
        <Select
          label="วิธีจ่ายค่าธรรมเนียม"
          value={values.fee_mode}
          onChange={set("fee_mode")}
          error={errors.fee_mode}
        >
          {FEE_MODES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
        <Select
          label="แหล่งเงินที่ใช้ผ่อน"
          value={values.funding_type}
          onChange={set("funding_type")}
          error={errors.funding_type}
        >
          {FUNDING.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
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
        )}
        <Select
          label="หมวดหมู่ (สำหรับรายงาน)"
          value={values.category_id}
          onChange={set("category_id")}
        >
          <option value="">ไม่ระบุ</option>
          {categories
            .filter((c) => c.kind === "expense")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </Select>
        <TextField
          label="หมายเหตุ"
          value={values.note}
          onChange={set("note")}
          error={errors.note}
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
      {blockedReason ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          {blockedReason}
        </p>
      ) : null}
      <Button
        type="submit"
        loading={submitting}
        disabled={blockedReason !== null}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
