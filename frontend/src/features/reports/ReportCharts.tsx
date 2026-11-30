import { useMemo, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { compactAxis } from "../../lib/format/chart";
import { ChartTooltip } from "../forecast/ChartTooltip";
import {
  buildCategoryChart,
  buildMonthlyChart,
  buildProjectionChart,
  buildSavingsChart,
} from "./reportChartData";
import type { Report } from "./schemas";

export type ReportChartKind =
  | "monthly"
  | "categories"
  | "projection"
  | "savings";

const GRID = "#94a3b8";
const TICK = { fontSize: 12, fill: "#64748b" };
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure
      aria-label={title}
      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <figcaption className="mb-2 text-base font-semibold">{title}</figcaption>
      <div className="h-64">{children}</div>
    </figure>
  );
}

export default function ReportCharts({
  report,
  charts,
}: {
  report: Report;
  charts: ReportChartKind[];
}) {
  const monthly = useMemo(
    () => buildMonthlyChart(report.monthly.rows),
    [report],
  );
  const categories = useMemo(
    () => buildCategoryChart(report.categories.items),
    [report],
  );
  const projection = useMemo(
    () => buildProjectionChart(report.debt.projection),
    [report],
  );
  const savings = useMemo(
    () => buildSavingsChart(report.savings.monthly),
    [report],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {charts.includes("monthly") ? (
        <Frame title="กราฟรายรับและรายจ่ายรายเดือน">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={MARGIN}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis dataKey="label" tick={TICK} />
              <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <Bar dataKey="income" name="รายรับ" fill="#0d9488" />
              <Bar dataKey="spending" name="รายจ่าย" fill="#e11d48" />
            </BarChart>
          </ResponsiveContainer>
        </Frame>
      ) : null}

      {charts.includes("categories") && categories.length > 0 ? (
        <Frame title="กราฟสัดส่วนค่าใช้จ่ายตามหมวดหมู่">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categories} layout="vertical" margin={MARGIN}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis type="number" tickFormatter={compactAxis} tick={TICK} />
              <YAxis type="category" dataKey="name" width={96} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="amount" name="ยอดรวม" fill="#0d9488" />
            </BarChart>
          </ResponsiveContainer>
        </Frame>
      ) : null}

      {charts.includes("projection") ? (
        <Frame title="กราฟยอดหนี้ผ่อนคงเหลือในอนาคต">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={projection} margin={MARGIN}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis dataKey="label" tick={TICK} interval="preserveStartEnd" />
              <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0} stroke="#94a3b8" />
              <Line
                type="monotone"
                dataKey="remaining"
                name="เงินต้นคงเหลือ"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Frame>
      ) : null}

      {charts.includes("savings") ? (
        <Frame title="กราฟแนวโน้มเงินออมสะสม">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={savings} margin={MARGIN}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis dataKey="label" tick={TICK} />
              <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <Line
                type="monotone"
                dataKey="cumulative"
                name="ยอดสะสม"
                stroke="#0d9488"
                strokeWidth={2}
                dot
              />
              <Line
                type="monotone"
                dataKey="added"
                name="ออมเพิ่มในเดือน"
                stroke="#94a3b8"
                strokeDasharray="5 5"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Frame>
      ) : null}
    </div>
  );
}
