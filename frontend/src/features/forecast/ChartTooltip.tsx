import { formatMoney } from "../../lib/format/money";

interface Item {
  dataKey?: unknown;
  name?: unknown;
  color?: string;
  payload?: Record<string, unknown>;
}

interface Props {
  active?: boolean;
  payload?: readonly Item[];
  label?: unknown;
}

/** Shows the server's original money strings (row.<dataKey>Text), never the plotted numbers. */
export function ChartTooltip({ active, payload, label }: Props) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2 text-xs shadow dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <p className="mb-1 font-medium">{String(label ?? "")}</p>
      <ul className="space-y-0.5">
        {payload.map((item) => {
          const key = String(item.dataKey ?? "");
          const text = item.payload?.[`${key}Text`];

          return (
            <li key={key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{String(item.name ?? key)}:</span>
              <span className="tabular-nums">
                {typeof text === "string" ? formatMoney(text) : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
