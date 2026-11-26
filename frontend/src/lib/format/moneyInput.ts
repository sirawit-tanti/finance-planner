/** What a person may type into an amount box (same shape the server accepts). */
export const MONEY_INPUT = /^\d{1,12}(\.\d{1,2})?$/;

export function isMoneyInput(value: string): boolean {
  return MONEY_INPUT.test(value.trim());
}

/** A valid amount that is greater than zero ("0", "0.00" are not). */
export function isPositiveMoneyInput(value: string): boolean {
  const v = value.trim();

  return MONEY_INPUT.test(v) && /[1-9]/.test(v);
}

/** "120.5" => "120.50", "007" => "7.00". String work only, no number is created. */
export function normalizeMoneyInput(value: string): string {
  const [integer = "0", decimals = ""] = value.trim().split(".");
  const cleaned = integer.replace(/^0+(?=\d)/, "");

  return `${cleaned === "" ? "0" : cleaned}.${decimals.padEnd(2, "0")}`;
}
