import { EMPTY_DATE, formatDate, type YearEra } from "./date";

/** "2026-11-19T12:05:00+00:00" => "19 พ.ย. 2569 19:05" (Thailand time, fixed +7h: no daylight saving). */
export function formatDateTime(iso: string, era: YearEra = "BE"): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return EMPTY_DATE;

  const local = new Date(ms + 7 * 60 * 60 * 1000).toISOString(); // yyyy-mm-ddThh:mm:ss.sssZ

  return `${formatDate(local.slice(0, 10), era)} ${local.slice(11, 16)}`;
}
