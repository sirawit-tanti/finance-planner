import { Money } from "../../components/ui/Money";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { formatMonth } from "../../lib/format/date";
import type { Comparison } from "./schemas";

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
      <dd className="text-lg font-semibold">{children}</dd>
    </div>
  );
}

/** Before / after of a forecast. Every number is the server's. */
export function ImpactSummary({ impact }: { impact: Comparison }) {
  const monthList = (keys: string[]) =>
    keys.map((k) => formatMonth(k)).join(", ");

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Figure label="เงินคงเหลือสิ้นช่วงเปลี่ยนไป">
          <Money value={impact.final_closing_delta} signed />
        </Figure>
        <Figure label="ยอดต่ำสุด ก่อน">
          <Money value={impact.lowest_balance_before} signed />
        </Figure>
        <Figure label="ยอดต่ำสุด หลัง">
          <Money value={impact.lowest_balance_after} signed />
        </Figure>
        <Figure label="ภาระผ่อนเพิ่ม">
          <Money value={impact.extra_debt_service} />
        </Figure>
        <Figure label="ดอกเบี้ยเพิ่ม">
          <Money value={impact.extra_interest} />
        </Figure>
        <Figure label="เงินออมที่กันไว้เปลี่ยนไป">
          <Money value={impact.savings_reserved_delta} signed />
        </Figure>
      </dl>

      {impact.new_risk_months.length > 0 ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          เดือนที่เสี่ยงมากขึ้น: {monthList(impact.new_risk_months)}
        </p>
      ) : null}
      {impact.resolved_risk_months.length > 0 ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          เดือนที่ปลอดภัยขึ้น: {monthList(impact.resolved_risk_months)}
        </p>
      ) : null}

      <div className="overflow-x-auto">
        <table aria-label="เปรียบเทียบรายเดือน" className="min-w-full text-sm">
          <thead className="text-xs text-slate-600 dark:text-slate-300">
            <tr>
              <th scope="col" className="px-2 py-1 text-left">
                เดือน
              </th>
              <th scope="col" className="px-2 py-1 text-right">
                ปลายเดือน ก่อน
              </th>
              <th scope="col" className="px-2 py-1 text-right">
                ปลายเดือน หลัง
              </th>
              <th scope="col" className="px-2 py-1 text-right">
                ผลต่าง
              </th>
              <th scope="col" className="px-2 py-1 text-left">
                ความเสี่ยงหลัง
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {impact.months.map((m) => (
              <tr key={m.key}>
                <th
                  scope="row"
                  className="whitespace-nowrap px-2 py-1 text-left font-medium"
                >
                  {formatMonth(m.key)}
                </th>
                <td className="px-2 py-1 text-right">
                  <Money value={m.closing_before} signed />
                </td>
                <td className="px-2 py-1 text-right">
                  <Money value={m.closing_after} signed />
                </td>
                <td className="px-2 py-1 text-right">
                  <Money value={m.closing_delta} signed />
                </td>
                <td className="px-2 py-1">
                  <RiskBadge risk={m.risk_after} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
