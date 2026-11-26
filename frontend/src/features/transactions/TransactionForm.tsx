import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { fieldErrors } from "../auth/authSchemas";
import type { AccountRef, CardRef, CategoryRef } from "../reference/refs";
import {
  CASH_METHODS,
  isCardType,
  METHOD_LABEL,
  TX_TYPES,
  TYPE_LABEL,
  txFormSchema,
  type TxFormValues,
  type TxRow,
  type TxType,
} from "./schemas";

interface Props {
  accounts: AccountRef[];
  categories: CategoryRef[];
  cards: CardRef[];
  /** null = a new transaction */
  initial: TxRow | null;
  today: string;
  onSubmit: (values: TxFormValues) => Promise<void>;
  onCancel: () => void;
}

function initialValues(
  initial: TxRow | null,
  accounts: AccountRef[],
  cards: CardRef[],
  today: string,
): TxFormValues {
  const account = accounts[0]?.id ?? "";
  const card = cards.find((c) => c.status === "active")?.id ?? "";

  if (initial === null) {
    return {
      type: "expense",
      txn_date: today,
      name: "",
      amount: "",
      category_id: "",
      payment_method: "cash",
      account_id: account,
      credit_card_id: card,
      note: "",
    };
  }

  return {
    type: initial.type,
    txn_date: initial.txn_date,
    name: initial.name,
    amount: initial.amount,
    category_id: initial.category_id ?? "",
    payment_method: isCardType(initial.type)
      ? "cash"
      : (initial.payment_method ?? "cash"),
    account_id: initial.account_id ?? account,
    credit_card_id: initial.credit_card_id ?? card,
    note: initial.note ?? "",
  };
}

export function TransactionForm({
  accounts,
  categories,
  cards,
  initial,
  today,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<TxFormValues>(() =>
    initialValues(initial, accounts, cards, today),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A row created by a recurring item keeps its links: the server only lets the plain fields change.
  const locked =
    initial !== null &&
    (initial.recurring_expense_id !== null ||
      initial.income_source_id !== null);
  const isCard = isCardType(values.type);
  const kind = values.type === "income" ? "income" : "expense";
  const activeCards = cards.filter((c) => c.status === "active");
  const set = (key: keyof TxFormValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = txFormSchema(today).safeParse(values);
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
      aria-label={initial ? "แก้ไขรายการ" : "เพิ่มรายการ"}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold">
        {initial ? "แก้ไขรายการ" : "เพิ่มรายการ"}
      </h2>
      {locked ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          รายการนี้เชื่อมกับรายการประจำ จึงแก้ประเภท วิธีชำระ และบัญชีไม่ได้
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="ประเภท"
          value={values.type}
          disabled={locked}
          onChange={(e) =>
            setValues((v) => ({
              ...v,
              type: e.target.value as TxType,
              category_id: "",
            }))
          }
        >
          {TX_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </Select>
        <TextField
          label="วันที่"
          type="date"
          max={today}
          value={values.txn_date}
          onChange={set("txn_date")}
          error={errors.txn_date}
        />
        <TextField
          label="ชื่อรายการ"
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
        <Select
          label="หมวดหมู่"
          value={values.category_id}
          onChange={set("category_id")}
          error={errors.category_id}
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

        {isCard ? (
          <Select
            label="บัตรเครดิต"
            value={values.credit_card_id}
            disabled={locked}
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
          <>
            <Select
              label="วิธีชำระเงิน"
              value={values.payment_method}
              disabled={locked}
              onChange={set("payment_method")}
              error={errors.payment_method}
            >
              {CASH_METHODS.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </Select>
            <Select
              label="บัญชี"
              value={values.account_id}
              disabled={locked}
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
          </>
        )}
        <TextField
          label="หมายเหตุ"
          value={values.note}
          onChange={set("note")}
          error={errors.note}
        />
      </div>

      {isCard && activeCards.length === 0 ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          ยังไม่มีบัตรเครดิต เพิ่มบัตรได้ที่เมนู "บัตรเครดิต"
        </p>
      ) : null}
      {isCard ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          รายการบัตรเครดิตยังไม่หักเงินสด จะหักเมื่อชำระบิลของบัตร
        </p>
      ) : null}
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
          บันทึก
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}
