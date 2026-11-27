/** Calendar-day arithmetic on "Y-m-d" strings (UTC, so the device timezone can never shift a day). */

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function ymdParts(ymd: string): [number, number, number] | null {
  const m = YMD.exec(ymd);

  return m === null ? null : [Number(m[1]), Number(m[2]), Number(m[3])];
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

export function addDays(ymd: string, n: number): string {
  const p = ymdParts(ymd);
  if (p === null) return ymd;

  return new Date(Date.UTC(p[0], p[1] - 1, p[2]) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  const a = ymdParts(from);
  const b = ymdParts(to);
  if (a === null || b === null) return 0;

  return Math.round(
    (Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / DAY_MS,
  );
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Day 31 in a 30-day month (or 29-31 in February) becomes the last day of that month. */
export function clampDate(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

/** Keeps the anchor's day-of-month, clamped: 31 Jan + 1 month = 28 Feb, 31 Jan + 2 months = 31 Mar. */
export function addMonths(ymd: string, n: number): string {
  const p = ymdParts(ymd);
  if (p === null) return ymd;

  const index = p[0] * 12 + (p[1] - 1) + n;

  return clampDate(
    Math.floor(index / 12),
    (((index % 12) + 12) % 12) + 1,
    p[2],
  );
}

/** 1 = Monday ... 7 = Sunday. */
export function isoWeekday(ymd: string): number {
  const p = ymdParts(ymd);
  if (p === null) return 0;
  const day = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();

  return day === 0 ? 7 : day;
}
