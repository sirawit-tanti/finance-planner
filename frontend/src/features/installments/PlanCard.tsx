import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { toFormErrors } from "../../lib/api/errors";
import { formatDate } from "../../lib/format/date";
import { isMoneyInput, normalizeMoneyInput } from "../../lib/format/moneyInput";
import { TextField } from "../../components/ui/TextField";
import {
  cancelPlan,
  fetchPayoffQuote,
  payInstallment,
  payoffPlan,
} from "./api";
import type { PlanView } from "./planData";
import { FREQUENCIES, METHODS, type PayoffQuote } from "./schemas";

const STATUS_LABEL: Record<string, string> = {
  active: "กำลังผ่อน",
  completed: "ผ่อนครบแล้ว",
  closed_early: "ปิดบัญชีก่อนกำหนด",
  cancelled: "ยกเลิก",
};
const ITEM_STATUS: Record<string, string> = {
  pending: "รอชำระ",
  paid: "ชำระแล้ว",
  cancelled: "ยกเลิก",
};

interface Props {
  view: PlanView;
  fundingName: string | null;
  online: boolean;
  today: string;
  /** called after the server changed something: the page syncs so the mirror catches up */
  onChanged: () => Promise<void>;
}

function errorText(error: unknown): string {
  const { fields, message } = toFormErrors(error);

  return message ?? Object.values(fields).join(" / ");
}

function Figure({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

export function PlanCard({
  view,
  fundingName,
  online,
  today,
  onChanged,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payoffOpen, setPayoffOpen] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [earlyFee, setEarlyFee] = useState("0");
  const [quote, setQuote] = useState<PayoffQuote | null>(null);

  const active = view.status === "active";
  const fromAccount = view.funding === "account";
  const canAct = active && online;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function payRow(id: string, no: number, total: string) {
    if (
      !window.confirm(
        `บันทึกการชำระงวด ${no} จำนวน ${total} บาท ลงวันที่วันนี้ใช่หรือไม่?`,
      )
    )
      return;

    void run(() => payInstallment(view.id, id, today));
  }

  function cancel() {
    if (
      !window.confirm(
        `ยกเลิกแผน "${view.name}" ใช่หรือไม่? งวดที่ยังไม่ชำระจะถูกยกเลิกทั้งหมด`,
      )
    )
      return;

    void run(() => cancelPlan(view.id));
  }

  async function loadQuote() {
    if (!isMoneyInput(discount) || !isMoneyInput(earlyFee)) {
      setError(
        "กรอกส่วนลดและค่าธรรมเนียมเป็นจำนวนเงินไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง",
      );

      return;
    }
    setBusy(true);
    setError(null);
    try {
      setQuote(
        await fetchPayoffQuote(
          view.id,
          normalizeMoneyInput(discount),
          normalizeMoneyInput(earlyFee),
        ),
      );
    } catch (e) {
      setQuote(null);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmPayoff() {
    if (quote === null) return;
    if (
      !window.confirm(
        `ปิดบัญชี "${view.name}" ยอด ${quote.payoff_amount} บาท ลงวันที่วันนี้ใช่หรือไม่?`,
      )
    )
      return;

    void run(async () => {
      await payoffPlan(
        view.id,
        today,
        normalizeMoneyInput(discount),
        normalizeMoneyInput(earlyFee),
      );
      setPayoffOpen(false);
      setQuote(null);
    });
  }

  const methodLabel =
    METHODS.find((m) => m.value === view.method)?.label ?? view.method;
  const frequencyLabel =
    FREQUENCIES.find((f) => f.value === view.frequency)?.label ??
    view.frequency;

  return (
    <section
      aria-label={view.name}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-semibold">{view.name}</h3>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
          {STATUS_LABEL[view.status] ?? view.status}
        </span>
        {view.overdueCount > 0 ? (
          <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
            เลยกำหนด {view.overdueCount} งวด
          </span>
        ) : null}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {methodLabel}
        {view.method !== "zero" ? ` ${Number(view.rate)}%` : ""} ·{" "}
        {view.termCount} งวด {frequencyLabel} ·{" "}
        {fromAccount ? "ตัดจากบัญชี" : "ผ่อนผ่านบัตร"}
        {fundingName ? ` ${fundingName}` : ""}
      </p>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Figure label="เงินต้นที่ผ่อน">
          <Money value={view.financed} />
        </Figure>
        <Figure label="ดอกเบี้ยรวม">
          <Money value={view.totalInterest} />
        </Figure>
        <Figure label="คงเหลือต้องจ่าย">
          <Money value={view.remainingTotal} />
        </Figure>
        <Figure label="ดอกเบี้ยที่เหลือ">
          <Money value={view.remainingInterest} />
        </Figure>
      </dl>
      <p className="text-sm">
        เหลือ {view.pendingCount} งวด · จ่ายแล้ว {view.paidCount} งวด
        {view.nextDue ? ` · งวดถัดไป ${formatDate(view.nextDue.dueDate)}` : ""}
      </p>

      <details>
        <summary className="cursor-pointer text-sm font-medium">
          ตารางงวด
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table
            aria-label={`ตารางงวดของ ${view.name}`}
            className="min-w-full text-sm"
          >
            <thead className="text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th scope="col" className="px-2 py-1 text-left">
                  งวด
                </th>
                <th scope="col" className="px-2 py-1 text-left">
                  ครบกำหนด
                </th>
                <th scope="col" className="px-2 py-1 text-right">
                  เงินต้น
                </th>
                <th scope="col" className="px-2 py-1 text-right">
                  ดอกเบี้ย
                </th>
                <th scope="col" className="px-2 py-1 text-right">
                  ค่าธรรมเนียม
                </th>
                <th scope="col" className="px-2 py-1 text-right">
                  ยอดชำระ
                </th>
                <th scope="col" className="px-2 py-1 text-left">
                  สถานะ
                </th>
                <th scope="col" className="px-2 py-1">
                  <span className="sr-only">ชำระ</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {view.items.map((i) => (
                <tr key={i.id}>
                  <th scope="row" className="px-2 py-1 text-left font-medium">
                    {i.no === 0 ? "ค่าธรรมเนียมแรกเริ่ม" : i.no}
                  </th>
                  <td className="whitespace-nowrap px-2 py-1">
                    {formatDate(i.dueDate)}
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={i.principal} />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={i.interest} />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={i.fee} />
                  </td>
                  <td className="px-2 py-1 text-right font-medium">
                    <Money value={i.total} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-1">
                    {ITEM_STATUS[i.status] ?? i.status}
                    {i.paidDate ? ` ${formatDate(i.paidDate)}` : ""}
                  </td>
                  <td className="px-2 py-1">
                    {i.status === "pending" && active && fromAccount ? (
                      <Button
                        variant="secondary"
                        className="px-2 py-1"
                        disabled={!online || busy}
                        onClick={() => payRow(i.id, i.no, i.total)}
                        aria-label={`ชำระงวด ${i.no}`}
                      >
                        ชำระ
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {!fromAccount && active ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          แผนนี้ผ่อนผ่านบัตรเครดิต ยอดอยู่ในบิลของบัตร ชำระที่เมนู "บัตรเครดิต"
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      {active ? (
        <div className="space-y-3">
          {payoffOpen && fromAccount ? (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                กรอกส่วนลดดอกเบี้ยและค่าธรรมเนียมปิดบัญชีตามใบแจ้งยอดของผู้ให้บริการ
                ถ้าไม่มี ปล่อยเป็น 0 (ระบบไม่สมมติว่ามีส่วนลด)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="ส่วนลดดอกเบี้ย (บาท)"
                  inputMode="decimal"
                  value={discount}
                  onChange={(e) => {
                    setDiscount(e.target.value);
                    setQuote(null);
                  }}
                />
                <TextField
                  label="ค่าธรรมเนียมปิดบัญชี (บาท)"
                  inputMode="decimal"
                  value={earlyFee}
                  onChange={(e) => {
                    setEarlyFee(e.target.value);
                    setQuote(null);
                  }}
                />
              </div>
              {quote ? (
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <Figure label="เงินต้นคงเหลือ">
                    <Money value={quote.remaining_principal} />
                  </Figure>
                  <Figure label="ดอกเบี้ยตามตาราง">
                    <Money value={quote.remaining_interest} />
                  </Figure>
                  <Figure label="ค่าธรรมเนียมตามตาราง">
                    <Money value={quote.remaining_fees} />
                  </Figure>
                  <Figure label="ยอดปิดบัญชี">
                    <Money value={quote.payoff_amount} />
                  </Figure>
                </dl>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => void loadQuote()}
                  disabled={!online || busy}
                >
                  ดูยอดปิดบัญชี
                </Button>
                <Button
                  onClick={confirmPayoff}
                  disabled={quote === null || !online || busy}
                >
                  ยืนยันปิดบัญชี
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPayoffOpen(false);
                    setQuote(null);
                  }}
                >
                  ยกเลิก
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {fromAccount ? (
                <Button
                  variant="secondary"
                  onClick={() => setPayoffOpen(true)}
                  disabled={!canAct}
                >
                  ปิดบัญชีก่อนกำหนด
                </Button>
              ) : null}
              <Button
                variant="ghost"
                onClick={cancel}
                disabled={!canAct || busy}
              >
                ยกเลิกแผน
              </Button>
            </div>
          )}
          {!online ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              ออฟไลน์อยู่ การชำระ ปิดบัญชี และยกเลิกต้องเชื่อมต่ออินเทอร์เน็ต
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
