const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

function index(ym: string): number {
  const [year = "0", month = "1"] = ym.split("-");

  return Number(year) * 12 + Number(month) - 1;
}

export function shiftMonth(ym: string, n: number): string {
  const i = index(ym) + n;

  return `${String(Math.floor(i / 12)).padStart(4, "0")}-${String((i % 12) + 1).padStart(2, "0")}`;
}

export function monthsBetween(from: string, to: string): number {
  return index(to) - index(from) + 1;
}

/** The last `months` months ending with the month of `today` ("Y-m-d"). */
export function presetRange(
  months: number,
  today: string,
): { from: string; to: string } {
  const to = today.slice(0, 7);

  return { from: shiftMonth(to, -(months - 1)), to };
}

export type RangeValidation =
  | { ok: true; value: { from: string; to: string } }
  | { ok: false; errors: { from?: string; to?: string } };

export function validateRange(from: string, to: string): RangeValidation {
  const errors: { from?: string; to?: string } = {};

  if (!MONTH.test(from)) errors.from = "กรุณาเลือกเดือนเริ่มต้น";
  if (!MONTH.test(to)) errors.to = "กรุณาเลือกเดือนสิ้นสุด";
  if (!errors.from && !errors.to) {
    if (from > to) errors.to = "เดือนสิ้นสุดต้องไม่ก่อนเดือนเริ่มต้น";
    else if (monthsBetween(from, to) > 36)
      errors.to = "เลือกได้ไม่เกิน 36 เดือน";
  }

  return errors.from || errors.to
    ? { ok: false, errors }
    : { ok: true, value: { from, to } };
}
