/**
 * PLOTTING ONLY. A chart needs numbers to place points; this is the single place where a money
 * string becomes a number, and the result is never added, compared for business rules, or shown
 * as an amount (tooltips and tables show the original string).
 */
export function toPlotNumber(value: string): number {
  const n = Number(value);

  return Number.isFinite(n) ? n : 0;
}

/** Axis labels only: 12500 => "12.5k", 1500000 => "1.5M". */
export function compactAxis(value: number): string {
  const abs = Math.abs(value);
  if (abs < 0.5) return "0";

  const sign = value < 0 ? "-" : "";
  const trim = (x: number): string => String(Number(x.toFixed(1)));
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000)}M`;
  if (abs >= 1_000) return `${sign}${trim(abs / 1_000)}k`;

  return `${sign}${Math.round(abs)}`;
}
