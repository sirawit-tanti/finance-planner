import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { formatDate } from "../../lib/format/date";
import type { AccountRef, CardRef } from "../reference/refs";
import type { StatementStatus, StatementView } from "./cardData";
import { PayStatementForm } from "./PayStatementForm";
import type { PayValues } from "./payValidation";
import { StatementBillForm } from "./StatementBillForm";

const STATUS_LABEL: Record<StatementStatus, string> = {
  unpaid: "ยังไม่ชำระ",
  partial: "ชำระบางส่วน",
  paid: "ชำระแล้ว",
};

interface Props {
  view: StatementView;
  card: CardRef;
  accounts: AccountRef[];
  today: string;
  online: boolean;
  onPay: (statementId: string, values: PayValues) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onSaveBill: (
    statementId: string,
    body: {
      interest_charged: string;
      fees_charged: string;
      min_payment: string;
    },
  ) => Promise<void>;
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

export function StatementItem({
  view,
  card,
  accounts,
  today,
  online,
  onPay,
  onDeletePayment,
  onSaveBill,
}: Props) {
  const [mode, setMode] = useState<"none" | "pay" | "bill">("none");

  return (
    <li className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">
          {view.issued
            ? `บิลตัดรอบ ${formatDate(view.statementDate)}`
            : `รอบที่จะตัดวันที่ ${formatDate(view.statementDate)}`}
        </p>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
          {view.issued ? STATUS_LABEL[view.status] : "ยังไม่ออกบิล"}
        </span>
        {view.isOverdue ? (
          <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
            เลยกำหนด
          </span>
        ) : null}
        {view.pendingCount > 0 ? (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            รอซิงค์ {view.pendingCount}
          </span>
        ) : null}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        รายการวันที่ {formatDate(view.cycleStart)} ถึง{" "}
        {formatDate(view.statementDate)} · ครบกำหนดชำระ{" "}
        {formatDate(view.dueDate)}
      </p>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Figure label="ยอดบิล">
          <Money value={view.amount} />
        </Figure>
        <Figure label="ชำระแล้ว">
          <Money value={view.effectivePaid} />
        </Figure>
        <Figure label="ค้างชำระ">
          <Money value={view.outstanding} signed />
        </Figure>
        <Figure label="ชำระขั้นต่ำ">
          <Money value={view.minPayment} />
        </Figure>
      </dl>
      {view.interest !== "0.00" || view.fees !== "0.00" ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          รวมดอกเบี้ย <Money value={view.interest} /> และค่าธรรมเนียม{" "}
          <Money value={view.fees} /> ตามใบแจ้งหนี้
        </p>
      ) : null}
      {view.carriedForward ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          ยอดค้างของบิลนี้ถูกยกไปรวมในบิลรอบถัดไปแล้ว ให้ชำระที่บิลล่าสุด
        </p>
      ) : null}

      {view.payments.length > 0 ? (
        <ul
          aria-label="ประวัติการชำระ"
          className="divide-y divide-slate-100 text-sm dark:divide-slate-800"
        >
          {view.payments.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 py-1.5"
            >
              <span>
                {formatDate(p.date)} · <Money value={p.amount} />
                {p.dirty ? (
                  <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                    รอซิงค์
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                aria-label={`ลบการชำระวันที่ ${formatDate(p.date)}`}
                onClick={() => void onDeletePayment(p.id)}
                className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600 dark:text-red-400 dark:hover:bg-red-950"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {mode === "pay" ? (
        <PayStatementForm
          outstanding={view.outstanding}
          minPayment={view.minPayment}
          accounts={accounts}
          defaultAccountId={card.payAccountId}
          today={today}
          onSubmit={async (values) => {
            await onPay(view.id, values);
            setMode("none");
          }}
          onCancel={() => setMode("none")}
        />
      ) : null}
      {mode === "bill" ? (
        <StatementBillForm
          initial={{
            interest: view.interest,
            fees: view.fees,
            minPayment: view.minPayment,
          }}
          online={online}
          onSubmit={async (body) => {
            await onSaveBill(view.id, body);
            setMode("none");
          }}
          onCancel={() => setMode("none")}
        />
      ) : null}

      {mode === "none" ? (
        <div className="flex flex-wrap gap-2">
          {view.payable ? (
            <Button onClick={() => setMode("pay")}>ชำระบิล</Button>
          ) : null}
          <Button variant="secondary" onClick={() => setMode("bill")}>
            บันทึกยอดจากใบแจ้งหนี้
          </Button>
        </div>
      ) : null}
    </li>
  );
}
