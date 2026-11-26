import { Card } from "../../components/ui/Card";
import { Money } from "../../components/ui/Money";
import { formatDate } from "../../lib/format/date";
import { ImpactSummary } from "./ImpactSummary";
import type { Simulation } from "./schemas";

export function SimulationResult({
  result,
  isCard,
}: {
  result: Simulation;
  isCard: boolean;
}) {
  const t = result.totals;

  return (
    <div className="space-y-4">
      <Card title="ผลการคำนวณ">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              ยอดผ่อนต่องวด
            </dt>
            <dd className="text-lg font-semibold">
              <Money value={t.monthly_payment} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              เงินต้นที่ผ่อน
            </dt>
            <dd className="text-lg font-semibold">
              <Money value={t.financed_amount} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              ดอกเบี้ยรวม
            </dt>
            <dd className="text-lg font-semibold">
              <Money value={t.interest} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              ค่าธรรมเนียมรวม
            </dt>
            <dd className="text-lg font-semibold">
              <Money value={t.fees} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              ยอดชำระรวม
            </dt>
            <dd className="text-lg font-semibold">
              <Money value={t.payable} />
            </dd>
          </div>
        </dl>
        {t.effective_annual_rate_percent !== null ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            ต้นทุนที่แท้จริงเทียบเป็นอัตราต่อปีประมาณ{" "}
            <span className="font-semibold">
              {t.effective_annual_rate_percent}%
            </span>{" "}
            (อัตราที่ใช้เทียบข้อเสนอต่าง ๆ ได้ตรงกว่าอัตราที่ประกาศ)
          </p>
        ) : null}
      </Card>

      <Card title="ผลต่อเงินคงเหลือในอนาคต">
        {isCard ? (
          <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
            ผ่อนผ่านบัตร ภาระไปอยู่ในยอดชำระบัตรจึงไม่นับเป็น "ภาระผ่อนเพิ่ม"
            แต่ผลต่อเงินคงเหลือถูกต้อง
          </p>
        ) : null}
        <ImpactSummary impact={result.impact} />
      </Card>

      <Card title="ตารางการชำระ">
        <div className="overflow-x-auto">
          <table aria-label="ตารางการชำระ" className="min-w-full text-sm">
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
                <th scope="col" className="px-2 py-1 text-right">
                  เงินต้นคงเหลือ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {result.schedule.map((r) => (
                <tr key={r.installment_no}>
                  <th scope="row" className="px-2 py-1 text-left font-medium">
                    {r.installment_no === 0
                      ? "ค่าธรรมเนียมแรกเริ่ม"
                      : r.installment_no}
                  </th>
                  <td className="whitespace-nowrap px-2 py-1">
                    {formatDate(r.due_date)}
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={r.principal} />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={r.interest} />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={r.fee} />
                  </td>
                  <td className="px-2 py-1 text-right font-medium">
                    <Money value={r.total_due} />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Money value={r.remaining_principal} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
