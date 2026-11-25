import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Money } from "../../components/ui/Money";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { formatMonth } from "../../lib/format/date";
import { moneySign } from "../../lib/format/money";
import { MonthDetail } from "./MonthDetail";
import type { ForecastMonth } from "./schemas";

interface Column {
  label: string;
  pick: (m: ForecastMonth) => string;
  signed?: boolean;
  strong?: boolean;
}

// One column per figure the server sends: nothing is added up in the browser.
const COLUMNS: Column[] = [
  { label: "เงินต้นเดือน", pick: (m) => m.opening_cash, signed: true },
  { label: "รายรับประจำ", pick: (m) => m.income_recurring },
  { label: "รายรับพิเศษ", pick: (m) => m.income_planned },
  { label: "รายจ่ายประจำ", pick: (m) => m.expense_recurring },
  { label: "รายจ่ายล่วงหน้า", pick: (m) => m.expense_planned },
  { label: "ค่าใช้จ่ายทั่วไป", pick: (m) => m.expense_general },
  { label: "ชำระบัตร", pick: (m) => m.card_payments },
  { label: "ผ่อนชำระ", pick: (m) => m.installments_total },
  { label: "ดอกเบี้ยผ่อน", pick: (m) => m.installment_interest },
  { label: "เงินออมที่กัน", pick: (m) => m.savings_reserved },
  {
    label: "ปลายเดือน",
    pick: (m) => m.closing_cash,
    signed: true,
    strong: true,
  },
  { label: "ต่ำสุดระหว่างเดือน", pick: (m) => m.min_balance, signed: true },
];

export function ForecastTable({ months }: { months: ForecastMonth[] }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table aria-label="ตารางพยากรณ์รายเดือน" className="min-w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <tr>
              <th
                scope="col"
                className="sticky left-0 bg-slate-50 px-3 py-2 text-left dark:bg-slate-800"
              >
                เดือน
              </th>
              {COLUMNS.map((c) => (
                <th
                  key={c.label}
                  scope="col"
                  className="whitespace-nowrap px-3 py-2 text-right font-medium"
                >
                  {c.label}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 text-left font-medium">
                ความเสี่ยง
              </th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => {
              const isOpen = open === m.key;
              const Chevron = isOpen ? ChevronDown : ChevronRight;

              return (
                <FragmentRows key={m.key}>
                  <tr className="border-t border-slate-100 dark:border-slate-800">
                    <th
                      scope="row"
                      className="sticky left-0 bg-white px-3 py-2 text-left font-medium dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`month-${m.key}`}
                        onClick={() => setOpen(isOpen ? null : m.key)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded focus-visible:outline-2 focus-visible:outline-teal-600"
                      >
                        <Chevron className="h-4 w-4" aria-hidden="true" />
                        {formatMonth(m.key)}
                        {m.is_partial ? (
                          <span className="text-xs font-normal text-slate-500">
                            (บางส่วน)
                          </span>
                        ) : null}
                      </button>
                    </th>
                    {COLUMNS.map((c) => {
                      const value = c.pick(m);
                      const muted = !c.signed && moneySign(value) === "zero";

                      return (
                        <td
                          key={c.label}
                          className={`whitespace-nowrap px-3 py-2 text-right ${c.strong ? "font-semibold" : ""} ${muted ? "text-slate-400 dark:text-slate-500" : ""}`}
                        >
                          <Money value={value} signed={c.signed} />
                        </td>
                      );
                    })}
                    <td className="px-3 py-2">
                      <RiskBadge risk={m.risk} />
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr
                      id={`month-${m.key}`}
                      className="bg-slate-50 dark:bg-slate-950"
                    >
                      <td colSpan={COLUMNS.length + 2}>
                        <MonthDetail month={m} />
                      </td>
                    </tr>
                  ) : null}
                </FragmentRows>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        ดอกเบี้ยผ่อนเป็นส่วนหนึ่งของ "ผ่อนชำระ" ไม่ได้บวกเพิ่ม ·
        กดที่ชื่อเดือนเพื่อดูที่มาของตัวเลขทุกรายการ
      </p>
    </div>
  );
}

function FragmentRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
