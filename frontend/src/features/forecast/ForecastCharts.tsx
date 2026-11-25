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
import { compactAxis, toPlotNumber } from "../../lib/format/chart";
import { buildChartRows } from "./chartData";
import { ChartTooltip } from "./ChartTooltip";
import type { ForecastMonth } from "./schemas";

export type ChartKind = "flow" | "balance" | "installments";

export interface ChartsProps {
  months: ForecastMonth[];
  emergencyFund: string;
  charts: ChartKind[];
}

const GRID = "#94a3b8";
const TICK = { fontSize: 12, fill: "#64748b" };
const TEAL = "#0d9488";
const ROSE = "#e11d48";
const AMBER = "#f59e0b";
const SLATE = "#94a3b8";

function ChartCard({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <figure
      aria-label={title}
      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <figcaption className="mb-2">
        <span className="text-base font-semibold">{title}</span>
        {note ? (
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {note}
          </span>
        ) : null}
      </figcaption>
      <div className="h-64">{children}</div>
    </figure>
  );
}

export default function ForecastCharts({
  months,
  emergencyFund,
  charts,
}: ChartsProps) {
  const rows = useMemo(() => buildChartRows(months), [months]);
  const reserve = toPlotNumber(emergencyFund);
  const hasInstallments = rows.some(
    (r) => r.principal > 0 || r.interest > 0 || r.fees > 0,
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {charts.includes("balance") ? (
        <ChartCard
          title="เงินคงเหลือปลายเดือน"
          note="เส้นประ = ยอดต่ำสุดระหว่างเดือน · เส้นแนวนอน = เงินสำรองฉุกเฉิน"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={rows}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis dataKey="label" tick={TICK} />
              <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <ReferenceLine y={0} stroke={ROSE} strokeOpacity={0.6} />
              {reserve > 0 ? (
                <ReferenceLine
                  y={reserve}
                  stroke={AMBER}
                  strokeDasharray="4 4"
                />
              ) : null}
              <Line
                type="monotone"
                dataKey="closing"
                name="ปลายเดือน"
                stroke={TEAL}
                strokeWidth={2}
                dot
              />
              <Line
                type="monotone"
                dataKey="min"
                name="ต่ำสุดระหว่างเดือน"
                stroke={SLATE}
                strokeDasharray="5 5"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      ) : null}

      {charts.includes("flow") ? (
        <ChartCard title="เงินเข้า / เงินออกรายเดือน">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis dataKey="label" tick={TICK} />
              <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <Bar dataKey="cashIn" name="เงินเข้า" fill={TEAL} />
              <Bar dataKey="cashOut" name="เงินออก" fill={ROSE} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      ) : null}

      {charts.includes("installments") && hasInstallments ? (
        <ChartCard
          title="ภาระผ่อนชำระรายเดือน"
          note="แยกเงินต้น ดอกเบี้ย และค่าธรรมเนียม"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID}
                strokeOpacity={0.4}
              />
              <XAxis dataKey="label" tick={TICK} />
              <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <Bar
                dataKey="principal"
                name="เงินต้น"
                stackId="debt"
                fill={TEAL}
              />
              <Bar
                dataKey="interest"
                name="ดอกเบี้ย"
                stackId="debt"
                fill={AMBER}
              />
              <Bar
                dataKey="fees"
                name="ค่าธรรมเนียม"
                stackId="debt"
                fill={SLATE}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      ) : null}
    </div>
  );
}
