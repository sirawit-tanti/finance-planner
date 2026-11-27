import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { TextField } from "../../components/ui/TextField";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import {
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "../../lib/format/moneyInput";
import type { OccurrenceItem } from "./occurrences";

interface Props {
  kind: "expense" | "income";
  items: OccurrenceItem[];
  defaultAmount: string;
  online: boolean;
  today: string;
  /** records the occurrence as a real transaction (works offline: goes to the outbox) */
  onRecord: (date: string, amount: string, txnDate: string) => Promise<void>;
  /** online only */
  onOverride: (
    date: string,
    amount: string | null,
    skipped: boolean,
  ) => Promise<void>;
  onClearOverride: (overrideId: string) => Promise<void>;
}

const AMOUNT_MESSAGE = "กรอกจำนวนเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)";

function RecordForm({
  kind,
  initialAmount,
  today,
  onSubmit,
  onCancel,
}: {
  kind: Props["kind"];
  initialAmount: string;
  today: string;
  onSubmit: (amount: string, txnDate: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(initialAmount);
  const [txnDate, setTxnDate] = useState(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!isPositiveMoneyInput(amount)) next.amount = AMOUNT_MESSAGE;
    if (formatDate(txnDate) === EMPTY_DATE)
      next.date = "กรุณาเลือกวันที่ที่ถูกต้อง";
    else if (txnDate > today) next.date = "วันที่ต้องไม่เป็นอนาคต";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    setFormError(null);
    try {
      await onSubmit(normalizeMoneyInput(amount), txnDate);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="บันทึกรอบนี้"
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={
            kind === "expense"
              ? "จำนวนเงินที่จ่ายจริง (บาท)"
              : "จำนวนเงินที่ได้รับ (บาท)"
          }
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={errors.amount}
        />
        <TextField
          label="วันที่ทำรายการ"
          type="date"
          max={today}
          value={txnDate}
          onChange={(e) => setTxnDate(e.target.value)}
          error={errors.date}
        />
      </div>
      {formError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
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

function AdjustForm({
  initialAmount,
  onSubmit,
  onCancel,
}: {
  initialAmount: string;
  onSubmit: (amount: string | null, skipped: boolean) => Promise<void>;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(initialAmount);
  const [skipped, setSkipped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!skipped && !isPositiveMoneyInput(amount)) {
      setError(AMOUNT_MESSAGE);

      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(skipped ? null : normalizeMoneyInput(amount), skipped);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="ปรับรอบนี้"
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <TextField
        label="ยอดสำหรับรอบนี้ (บาท)"
        inputMode="decimal"
        value={amount}
        disabled={skipped}
        onChange={(e) => setAmount(e.target.value)}
        error={error ?? undefined}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={skipped}
          onChange={(e) => setSkipped(e.target.checked)}
        />
        ข้ามรอบนี้ (ไม่เกิดรายการ)
      </label>
      <div className="flex gap-2">
        <Button type="submit" loading={submitting}>
          บันทึกการปรับ
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}

/** The occurrences of one recurring rule that still need an answer: record them, adjust them or skip them. */
export function OccurrenceList({
  kind,
  items,
  defaultAmount,
  online,
  today,
  onRecord,
  onOverride,
  onClearOverride,
}: Props) {
  const [open, setOpen] = useState<{
    date: string;
    mode: "record" | "adjust";
  } | null>(null);
  const verb = kind === "expense" ? "จ่าย" : "รับ";

  if (items.length === 0)
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        ไม่มีรอบที่ต้องบันทึก
      </p>
    );

  return (
    <ul
      aria-label="รอบที่ต้องบันทึก"
      className="divide-y divide-slate-100 dark:divide-slate-800"
    >
      {items.map((item) => {
        const skipped = item.override?.skipped === true;
        const amount = item.override?.amount ?? defaultAmount;
        const label = formatDate(item.date);

        return (
          <li key={item.date} className="space-y-2 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">
                  {label}{" "}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal dark:bg-slate-800">
                    {skipped
                      ? "ข้ามรอบนี้"
                      : item.due
                        ? "ถึงกำหนดแล้ว"
                        : "กำลังจะถึง"}
                  </span>
                </p>
                {!skipped ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ยอด <Money value={amount} />
                    {item.override?.amount ? " (ปรับแล้ว)" : ""}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1">
                {!skipped ? (
                  <Button
                    variant="secondary"
                    className="px-2 py-1"
                    aria-label={`บันทึกรอบ ${label}`}
                    onClick={() => setOpen({ date: item.date, mode: "record" })}
                  >
                    บันทึกว่า{verb}แล้ว
                  </Button>
                ) : null}
                {!skipped ? (
                  <Button
                    variant="ghost"
                    className="px-2 py-1"
                    aria-label={`ปรับรอบ ${label}`}
                    disabled={!online}
                    onClick={() => setOpen({ date: item.date, mode: "adjust" })}
                  >
                    ปรับรอบนี้
                  </Button>
                ) : null}
                {item.override ? (
                  <Button
                    variant="ghost"
                    className="px-2 py-1"
                    aria-label={`ยกเลิกการปรับรอบ ${label}`}
                    disabled={!online}
                    onClick={() => void onClearOverride(item.override!.id)}
                  >
                    ยกเลิกการปรับ
                  </Button>
                ) : null}
              </div>
            </div>
            {open?.date === item.date && open.mode === "record" ? (
              <RecordForm
                kind={kind}
                initialAmount={amount}
                today={today}
                onSubmit={async (value, txnDate) => {
                  await onRecord(item.date, value, txnDate);
                  setOpen(null);
                }}
                onCancel={() => setOpen(null)}
              />
            ) : null}
            {open?.date === item.date && open.mode === "adjust" ? (
              <AdjustForm
                initialAmount={amount}
                onSubmit={async (value, skip) => {
                  await onOverride(item.date, value, skip);
                  setOpen(null);
                }}
                onCancel={() => setOpen(null)}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
