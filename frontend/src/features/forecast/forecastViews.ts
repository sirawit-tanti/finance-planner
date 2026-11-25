import { EMPTY_DATE, formatDate } from "../../lib/format/date";

export type ViewId = "current" | "next" | "3" | "6" | "12" | "24" | "custom";

export const VIEW_OPTIONS: { id: ViewId; label: string }[] = [
  { id: "current", label: "เดือนปัจจุบัน" },
  { id: "next", label: "เดือนถัดไป" },
  { id: "3", label: "3 เดือน" },
  { id: "6", label: "6 เดือน" },
  { id: "12", label: "12 เดือน" },
  { id: "24", label: "24 เดือน" },
  { id: "custom", label: "กำหนดเอง" },
];

export interface CustomRange {
  from: string;
  months: number;
}

export interface ResolvedView {
  /** how many months to ask the server for */
  months: number;
  from: string | undefined;
  /** "next" asks for 2 months and shows only the second */
  pick: "all" | "next";
}

export function resolveView(
  id: ViewId,
  custom: CustomRange | null,
): ResolvedView {
  switch (id) {
    case "current":
      return { months: 1, from: undefined, pick: "all" };
    case "next":
      return { months: 2, from: undefined, pick: "next" };
    case "3":
      return { months: 3, from: undefined, pick: "all" };
    case "6":
      return { months: 6, from: undefined, pick: "all" };
    case "12":
      return { months: 12, from: undefined, pick: "all" };
    case "24":
      return { months: 24, from: undefined, pick: "all" };
    case "custom":
      return custom
        ? { months: custom.months, from: custom.from, pick: "all" }
        : { months: 12, from: undefined, pick: "all" };
  }
}

export function visibleMonths<T>(months: T[], pick: "all" | "next"): T[] {
  return pick === "next" ? months.slice(1, 2) : months;
}

export type CustomValidation =
  | { ok: true; value: CustomRange }
  | { ok: false; errors: { from?: string; months?: string } };

export function validateCustom(
  fromText: string,
  monthsText: string,
): CustomValidation {
  const errors: { from?: string; months?: string } = {};

  if (formatDate(fromText) === EMPTY_DATE)
    errors.from = "กรุณาเลือกวันที่ที่ถูกต้อง";

  const months = /^\d+$/.test(monthsText.trim())
    ? Number(monthsText.trim())
    : 0;
  if (months < 1 || months > 36) errors.months = "จำนวนเดือนต้องเป็นเลข 1–36";

  return errors.from || errors.months
    ? { ok: false, errors }
    : { ok: true, value: { from: fromText, months } };
}
