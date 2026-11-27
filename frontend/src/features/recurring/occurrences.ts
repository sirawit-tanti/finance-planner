import {
  addDays,
  clampDate,
  diffDays,
  isoWeekday,
  ymdParts,
} from "../../lib/format/dateMath";

export const WEEKDAYS = [
  "จันทร์",
  "อังคาร",
  "พุธ",
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
  "อาทิตย์",
];

export interface Schedule {
  frequency: string;
  dayOfMonth: number | null;
  weekday: number | null;
  startDate: string;
  endDate: string | null;
}

/**
 * The ORIGINAL occurrence dates of a recurring rule inside [from, to] (before any weekend shift):
 * the same key the server uses to match "this occurrence was paid". Monthly and yearly keep the
 * day of month with month-end clamping; weekly and biweekly count from the first matching weekday.
 */
export function occurrencesBetween(
  s: Schedule,
  from: string,
  to: string,
): string[] {
  if (from > to) return [];

  const out: string[] = [];
  const inRange = (d: string): boolean =>
    d >= from &&
    d <= to &&
    d >= s.startDate &&
    (s.endDate === null || d <= s.endDate);
  const start = ymdParts(s.startDate);
  const lo = ymdParts(from);
  const hi = ymdParts(to);
  if (start === null || lo === null || hi === null) return out;

  if (s.frequency === "monthly" && s.dayOfMonth !== null) {
    const first = Math.max(
      start[0] * 12 + start[1] - 1,
      lo[0] * 12 + lo[1] - 1,
    );
    for (let i = first; i <= hi[0] * 12 + hi[1] - 1; i++) {
      const d = clampDate(Math.floor(i / 12), (i % 12) + 1, s.dayOfMonth);
      if (inRange(d)) out.push(d);
    }
  } else if (s.frequency === "yearly" && s.dayOfMonth !== null) {
    for (let year = lo[0]; year <= hi[0]; year++) {
      const d = clampDate(year, start[1], s.dayOfMonth);
      if (inRange(d)) out.push(d);
    }
  } else if (
    (s.frequency === "weekly" || s.frequency === "biweekly") &&
    s.weekday !== null
  ) {
    const step = s.frequency === "weekly" ? 7 : 14;
    const first = addDays(
      s.startDate,
      (s.weekday - isoWeekday(s.startDate) + 7) % 7,
    );
    let current = first;
    if (first < from)
      current = addDays(first, Math.floor(diffDays(first, from) / step) * step);
    for (; current <= to; current = addDays(current, step)) {
      if (inRange(current)) out.push(current);
    }
  }

  return out;
}

export function describeSchedule(s: Schedule): string {
  const day = s.dayOfMonth === null ? "" : String(s.dayOfMonth);
  const weekday = s.weekday === null ? "" : (WEEKDAYS[s.weekday - 1] ?? "");

  switch (s.frequency) {
    case "monthly":
      return `ทุกเดือน วันที่ ${day}`;
    case "yearly":
      return `ทุกปี วันที่ ${day}`;
    case "weekly":
      return `ทุกสัปดาห์ วัน${weekday}`;
    case "biweekly":
      return `ทุก 2 สัปดาห์ วัน${weekday}`;
    default:
      return s.frequency;
  }
}

export interface OverrideInfo {
  id: string;
  amount: string | null;
  skipped: boolean;
}

export interface OccurrenceItem {
  /** the original occurrence date: the key sent to the server */
  date: string;
  /** the date has arrived (shown as "ถึงกำหนดแล้ว") */
  due: boolean;
  override: OverrideInfo | null;
}

export const PAST_DAYS = 60;
export const AHEAD_DAYS = 45;

/** Occurrences worth acting on: not yet recorded, within the window. */
export function buildOccurrenceItems(
  schedule: Schedule,
  settled: Set<string>,
  overrides: Map<string, OverrideInfo>,
  today: string,
): OccurrenceItem[] {
  return occurrencesBetween(
    schedule,
    addDays(today, -PAST_DAYS),
    addDays(today, AHEAD_DAYS),
  )
    .filter((date) => !settled.has(date))
    .map((date) => ({
      date,
      due: date <= today,
      override: overrides.get(date) ?? null,
    }));
}
