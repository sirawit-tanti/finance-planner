import { Money } from "./Money";

export type Cell = string | number | null;

export interface Column {
  key: string;
  label: string;
  kind?: "text" | "money" | "int" | "percent";
  /** colour negative money red */
  signed?: boolean;
}

interface Props {
  label: string;
  columns: Column[];
  rows: Record<string, Cell>[];
  footer?: Record<string, Cell> | null;
  empty?: string;
}

function renderCell(column: Column, value: Cell) {
  if (value === null || value === "") return "—";
  if (column.kind === "money")
    return <Money value={String(value)} signed={column.signed} />;
  if (column.kind === "percent") return `${value}%`;

  return String(value);
}

/** A plain accessible table. Money cells are the server's strings, never recalculated here. */
export function DataTable({
  label,
  columns,
  rows,
  footer = null,
  empty = "ไม่มีข้อมูล",
}: Props) {
  if (rows.length === 0)
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">{empty}</p>
    );

  const align = (c: Column): string =>
    c.kind === undefined || c.kind === "text" ? "text-left" : "text-right";
  const [first, ...rest] = columns;

  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="min-w-full text-sm">
        <thead className="text-xs text-slate-600 dark:text-slate-300">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`whitespace-nowrap px-2 py-1 font-medium ${align(c)}`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row, index) => (
            <tr key={index}>
              {first ? (
                <th
                  scope="row"
                  className={`whitespace-nowrap px-2 py-1 font-medium ${align(first)}`}
                >
                  {renderCell(first, row[first.key] ?? null)}
                </th>
              ) : null}
              {rest.map((c) => (
                <td
                  key={c.key}
                  className={`whitespace-nowrap px-2 py-1 ${align(c)}`}
                >
                  {renderCell(c, row[c.key] ?? null)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && first ? (
          <tfoot className="border-t border-slate-300 font-semibold dark:border-slate-600">
            <tr>
              <th scope="row" className={`px-2 py-1 ${align(first)}`}>
                {renderCell(first, footer[first.key] ?? null)}
              </th>
              {rest.map((c) => (
                <td
                  key={c.key}
                  className={`whitespace-nowrap px-2 py-1 ${align(c)}`}
                >
                  {renderCell(c, footer[c.key] ?? null)}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
