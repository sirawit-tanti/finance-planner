/**
 * Dates are plain calendar days ("2026-11-19"), stored as Gregorian (ค.ศ.) and shown as
 * Buddhist Era (พ.ศ.) by default. No Date object is created from the string for display,
 * so the device timezone can never shift a day.
 */

import { getEra, type YearEra } from "./era";

export type { YearEra };

const MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
const BUDDHIST_OFFSET = 543;

export const EMPTY_DATE = "—";

function displayYear(year: number, era: YearEra): number {
  return era === "BE" ? year + BUDDHIST_OFFSET : year;
}

/** "2026-11-19" => "19 พ.ย. 2569". An impossible date ("2026-02-30") => "—". */
export function formatDate(ymd: string, era: YearEra = getEra()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (match === null) return EMPTY_DATE;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  const real =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  if (!real) return EMPTY_DATE;

  return `${day} ${MONTHS[month - 1]} ${displayYear(year, era)}`;
}

/** "2026-11" => "พ.ย. 2569" */
export function formatMonth(key: string, era: YearEra = getEra()): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (match === null) return EMPTY_DATE;

  const month = Number(match[2]);
  if (month < 1 || month > 12) return EMPTY_DATE;

  return `${MONTHS[month - 1]} ${displayYear(Number(match[1]), era)}`;
}

/** Today in Thailand as Y-m-d. Thailand has no daylight saving, so a fixed +7h is exact. */
export function todayBangkok(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
