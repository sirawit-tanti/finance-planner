import { Money } from "../../components/ui/Money";
import { formatDate, formatMonth } from "../../lib/format/date";
import { formatMoney } from "../../lib/format/money";
import type { ForecastMonth } from "./schemas";

const KIND_LABEL: Record<string, string> = {
  income_recurring: "รายรับประจำ",
  income_planned: "รายรับพิเศษ",
  expense_recurring: "รายจ่ายประจำ",
  expense_planned: "รายจ่ายล่วงหน้า",
  expense_general: "ค่าใช้จ่ายทั่วไป (ประมาณการ)",
  card_payment: "ชำระบัตรเครดิต",
  installment: "ผ่อนชำระ",
  savings_reserve: "เงินออม (กันไว้ ไม่ลดเงินสด)",
};
const DIRECTION_LABEL: Record<string, string> = {
  in: "เข้า",
  out: "ออก",
  reserve: "กันไว้",
};

/** "Where does this number come from": every event of the month, plus the month's key figures. */
export function MonthDetail({ month }: { month: ForecastMonth }) {
  const events = [...month.events].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );

  return (
    <div className="space-y-3 p-3">
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-slate-500 dark:text-slate-400">
            ยอดต่ำสุดระหว่างเดือน
          </dt>
          <dd>
            <Money value={month.min_balance} signed />{" "}
            <span className="text-xs text-slate-500">
              ณ {formatDate(month.min_balance_date)}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">
            เงินออมที่กันสะสม
          </dt>
          <dd>
            <Money value={month.reserved_cumulative} />
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">
            เงินที่ใช้ได้จริงปลายเดือน
          </dt>
          <dd>
            <Money value={month.free_cash} signed />
          </dd>
        </div>
      </dl>

      {events.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ไม่มีรายการในเดือนนี้
        </p>
      ) : (
        <ul
          aria-label={`รายการของ ${formatMonth(month.key)}`}
          className="divide-y divide-slate-100 text-sm dark:divide-slate-800"
        >
          {events.map((e, index) => (
            <li
              key={`${e.date}-${e.label}-${index}`}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
            >
              <div>
                <p className="font-medium">{e.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatDate(e.date)} · {KIND_LABEL[e.kind] ?? e.kind}
                </p>
                {e.principal !== null ||
                e.interest !== null ||
                e.fee !== null ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {`เงินต้น ${formatMoney(e.principal ?? "0")} · ดอกเบี้ย ${formatMoney(e.interest ?? "0")} · ค่าธรรมเนียม ${formatMoney(e.fee ?? "0")}`}
                  </p>
                ) : null}
              </div>
              <p className="text-right">
                <span className="mr-2 text-xs text-slate-500 dark:text-slate-400">
                  {DIRECTION_LABEL[e.direction] ?? e.direction}
                </span>
                <Money value={e.amount} className="font-medium" />
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
