import { useMemo } from "react";
import {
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
import { formatMonth } from "../../lib/format/date";
import { ChartTooltip } from "../forecast/ChartTooltip";
import type { Comparison } from "../installments/schemas";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Plotting only: the numbers place the points, the tooltip shows the server's original strings. */
export default function ComparisonChart({
  comparison,
}: {
  comparison: Comparison;
}) {
  const rows = useMemo(
    () =>
      comparison.months.map((m) => ({
        label: formatMonth(m.key),
        before: toPlotNumber(m.closing_before),
        beforeText: m.closing_before,
        after: toPlotNumber(m.closing_after),
        afterText: m.closing_after,
      })),
    [comparison],
  );

  return (
    <figure aria-label="กราฟเปรียบเทียบเงินคงเหลือ" className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#94a3b8"
            strokeOpacity={0.4}
          />
          <XAxis dataKey="label" tick={TICK} />
          <YAxis tickFormatter={compactAxis} width={48} tick={TICK} />
          <Tooltip content={<ChartTooltip />} />
          <Legend />
          <ReferenceLine y={0} stroke="#e11d48" strokeOpacity={0.6} />
          <Line
            type="monotone"
            dataKey="before"
            name="ก่อน"
            stroke="#94a3b8"
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="after"
            name="หลัง"
            stroke="#0d9488"
            strokeWidth={2}
            dot
          />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}
