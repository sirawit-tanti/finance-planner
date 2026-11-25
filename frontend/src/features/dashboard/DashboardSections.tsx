import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../components/ui/Card";
import { Money } from "../../components/ui/Money";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StaleNotice } from "../../components/ui/StaleNotice";
import { formatDate, formatMonth } from "../../lib/format/date";
import { LazyCharts } from "../forecast/LazyCharts";
import type { Forecast } from "../forecast/schemas";
import type { QueryView } from "../sync/useSnapshotQuery";
import type { Dashboard } from "./schemas";

const STATUS_LABEL: Record<string, string> = {
  unpaid: "ยังไม่ชำระ",
  partial: "ชำระบางส่วน",
  paid: "ชำระแล้ว",
};

function StatCard({
  label,
  value,
  signed = false,
  children,
}: {
  label: string;
  value: string;
  signed?: boolean;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold">
        <Money value={value} signed={signed} />
      </p>
      {children}
    </section>
  );
}

function Line({
  label,
  value,
  signed = false,
}: {
  label: string;
  value: string;
  signed?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd>
        <Money value={value} signed={signed} />
      </dd>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm text-slate-500 dark:text-slate-400">{children}</p>
  );
}

interface Props {
  data: Dashboard;
  savedAt: string | null;
  pending: number;
  chart: QueryView<Forecast>;
}

export function DashboardBody({ data, savedAt, pending, chart }: Props) {
  const m = data.month;
  const duty = data.obligations_before_next_income;
  const closing = Object.entries(data.forecast.closing_after).sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  );

  return (
    <>
      <StaleNotice savedAt={savedAt} pending={pending} />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        ข้อมูล ณ วันที่ {formatDate(data.as_of)}
      </p>

      {data.forecast.risk_months.length > 0 ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          เดือนที่เสี่ยงเงินไม่พอ:{" "}
          {data.forecast.risk_months.map((k) => formatMonth(k)).join(", ")}{" "}
          <Link to="/forecast" className="font-medium underline">
            ดูรายละเอียด
          </Link>
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="เงินสดคงเหลือ" value={data.cash_now} signed />
        <StatCard
          label="เงินที่ใช้จ่ายได้จริง"
          value={data.free_to_spend}
          signed
        >
          <details className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            <summary className="cursor-pointer">คำนวณมาจากอะไร</summary>
            <dl className="mt-2 space-y-1">
              <Line label="เงินสดตอนนี้" value={data.cash_now} />
              <Line
                label={`− ภาระก่อนเงินเดือนรอบหน้า (ถึง ${formatDate(duty.until)})`}
                value={duty.amount}
              />
              <Line
                label="− เงินออมที่กันในรอบนี้"
                value={m.savings_reserved}
              />
              <Line label="− เงินสำรองฉุกเฉิน" value={data.emergency_fund} />
            </dl>
          </details>
        </StatCard>
        <StatCard label="เงินสำรองฉุกเฉิน" value={data.emergency_fund} />
        <StatCard
          label="เงินออมที่แนะนำต่อเดือน"
          value={data.savings.recommended_monthly}
        >
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            คิดจากส่วนเกินต่ำสุดของเดือนที่ครบ
          </p>
        </StatCard>
      </div>

      <Card title="สรุปเดือนนี้" action={<RiskBadge risk={m.risk} />}>
        {m.is_partial ? (
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            นับตั้งแต่วันที่ {formatDate(data.as_of)} ถึง {formatDate(m.end)}{" "}
            (รายการก่อนหน้านั้นอยู่ในเงินสดคงเหลือแล้ว)
          </p>
        ) : null}
        <table aria-label="สรุปเดือนนี้" className="w-full text-sm">
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {[
              ["รายรับ", m.income],
              ["รายจ่ายประจำ", m.expense_recurring],
              ["ค่าใช้จ่ายทั่วไป (ประมาณการ)", m.expense_general],
              ["ชำระบัตรเครดิต", m.card_payments],
              ["ผ่อนชำระ", m.installments],
              ["เงินออมที่กันไว้", m.savings_reserved],
            ].map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className="py-2 text-left font-normal">
                  {label}
                </th>
                <td className="py-2 text-right">
                  <Money value={value as string} />
                </td>
              </tr>
            ))}
            <tr className="font-medium">
              <th scope="row" className="py-2 text-left">
                รวมเงินเข้า
              </th>
              <td className="py-2 text-right">
                <Money value={m.total_in} />
              </td>
            </tr>
            <tr className="font-medium">
              <th scope="row" className="py-2 text-left">
                รวมเงินออก
              </th>
              <td className="py-2 text-right">
                <Money value={m.total_out} />
              </td>
            </tr>
            <tr className="font-semibold">
              <th scope="row" className="py-2 text-left">
                เงินคงเหลือปลายเดือน
              </th>
              <td className="py-2 text-right">
                <Money value={m.closing_cash} signed />
              </td>
            </tr>
            <tr>
              <th scope="row" className="py-2 text-left font-normal">
                ยอดต่ำสุดระหว่างเดือน
              </th>
              <td className="py-2 text-right">
                <Money value={m.min_balance} signed />
              </td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card title="ภาระก่อนเงินเดือนรอบหน้า">
        <p className="text-2xl font-semibold">
          <Money value={duty.amount} />
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {duty.next_income_date
            ? `รายจ่ายที่ครบกำหนดก่อนรายรับถัดไปวันที่ ${formatDate(duty.next_income_date)}`
            : `ไม่พบรายรับประจำที่กำลังจะเข้า จึงนับถึงสิ้นรอบเดือน (${formatDate(duty.until)})`}
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="บัตรเครดิต"
          action={
            <Link
              to="/credit-cards"
              className="text-sm font-medium text-teal-700 underline dark:text-teal-300"
            >
              ทั้งหมด
            </Link>
          }
        >
          {data.cards.length === 0 ? (
            <Empty>ยังไม่มีบัตรเครดิต</Empty>
          ) : (
            <ul className="space-y-4">
              {data.cards.map((card) => (
                <li key={card.id} className="space-y-1 text-sm">
                  <p className="font-medium">
                    {card.name}{" "}
                    <span className="font-normal text-slate-500">
                      · {card.bank}
                    </span>
                  </p>
                  {card.issued ? (
                    <p>
                      บิลล่าสุด{" "}
                      <Money
                        value={card.issued.outstanding}
                        className="font-medium"
                      />{" "}
                      ครบกำหนด {formatDate(card.issued.due_date)}{" "}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                        {STATUS_LABEL[card.issued.status] ?? card.issued.status}
                      </span>
                      {card.issued.is_overdue ? (
                        <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                          เลยกำหนด
                        </span>
                      ) : null}
                    </p>
                  ) : (
                    <p className="text-slate-500">ยังไม่มีบิลที่ออกแล้ว</p>
                  )}
                  {card.open ? (
                    <p className="text-slate-600 dark:text-slate-300">
                      ยอดใหม่รอบถัดไป <Money value={card.open.fresh_amount} />
                      {card.open.due_date
                        ? ` ครบกำหนด ${formatDate(card.open.due_date)}`
                        : ""}
                    </p>
                  ) : null}
                  <p className="text-slate-600 dark:text-slate-300">
                    ยอดค้างรวม <Money value={card.total_owed} />
                    {card.available_credit !== null ? (
                      <>
                        {" "}
                        · วงเงินเหลือ <Money value={card.available_credit} />
                      </>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="ผ่อนชำระ"
          action={
            <Link
              to="/installments"
              className="text-sm font-medium text-teal-700 underline dark:text-teal-300"
            >
              ทั้งหมด
            </Link>
          }
        >
          {data.installments.active_count === 0 ? (
            <Empty>ไม่มีรายการผ่อนที่ค้างอยู่</Empty>
          ) : (
            <>
              <p className="text-sm">
                คงเหลือทั้งหมด{" "}
                <Money
                  value={data.installments.remaining_total}
                  className="font-medium"
                />
                {data.installments.debt_free_date
                  ? ` · หมดภาระ ${formatDate(data.installments.debt_free_date)}`
                  : ""}
              </p>
              <ul className="mt-3 space-y-3">
                {data.installments.items.map((item) => (
                  <li key={item.id} className="text-sm">
                    <p className="font-medium">{item.name}</p>
                    <p className="text-slate-600 dark:text-slate-300">
                      เหลือ {item.remaining_installments} งวด · งวดถัดไป{" "}
                      {formatDate(item.next_due_date)}{" "}
                      <Money value={item.next_amount} />
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ดอกเบี้ยที่เหลือ <Money value={item.remaining_interest} />
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <Card
        title="เป้าหมายออม"
        action={
          <Link
            to="/savings"
            className="text-sm font-medium text-teal-700 underline dark:text-teal-300"
          >
            ทั้งหมด
          </Link>
        }
      >
        {data.savings.goals.length === 0 ? (
          <Empty>ยังไม่มีเป้าหมายออม</Empty>
        ) : (
          <ul className="space-y-4">
            {data.savings.goals.map((goal) => (
              <li key={goal.id} className="space-y-1 text-sm">
                <p className="flex justify-between gap-2">
                  <span className="font-medium">{goal.name}</span>
                  <span>
                    <Money value={goal.saved_amount} /> /{" "}
                    <Money value={goal.target_amount} />
                  </span>
                </p>
                <div
                  role="progressbar"
                  aria-label={`ความคืบหน้า ${goal.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Number(goal.progress_percent)}
                  className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                >
                  <div
                    className="h-full bg-teal-600 dark:bg-teal-400"
                    style={{ width: `${goal.progress_percent}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {goal.progress_percent}%
                  {goal.months_to_goal === null
                    ? " · ยังไม่ได้ตั้งเงินออมรายเดือน"
                    : ` · อีกประมาณ ${goal.months_to_goal} เดือน`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="คาดการณ์เงินคงเหลือ"
        action={
          <Link
            to="/forecast"
            className="text-sm font-medium text-teal-700 underline dark:text-teal-300"
          >
            ดูละเอียด
          </Link>
        }
      >
        <dl className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {closing.map(([n, value]) => (
            <div key={n}>
              <dt className="text-slate-500 dark:text-slate-400">
                อีก {n} เดือน
              </dt>
              <dd className="font-medium">
                <Money value={value} signed />
              </dd>
            </div>
          ))}
        </dl>
        {chart.status === "ready" ? (
          <LazyCharts
            months={chart.data.months}
            emergencyFund={chart.data.emergency_fund}
            charts={["balance", "flow"]}
          />
        ) : chart.status === "loading" ? (
          <Empty>กำลังโหลดกราฟ...</Empty>
        ) : (
          <Empty>โหลดกราฟไม่ได้ในขณะนี้</Empty>
        )}
      </Card>
    </>
  );
}
