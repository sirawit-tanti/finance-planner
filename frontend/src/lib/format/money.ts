import Big from "big.js";

/**
 * DISPLAY ONLY. Money arrives from the API as a string ("2665.46") and is never
 * added, subtracted or compared as a number in the browser: Laravel does all the maths.
 * big.js rounds half-up by default, the same rule the server uses.
 */

export const EMPTY = "—";

function parse(value: string): Big | null {
  try {
    return new Big(value);
  } catch {
    return null;
  }
}

/** "1234567.891" => "1,234,567.89". Anything that is not a number => "—". */
export function formatNumber(value: string): string {
  const big = parse(value);
  if (big === null) return EMPTY;

  const fixed = big.toFixed(2);
  const negative = fixed.startsWith("-");
  const unsigned = negative ? fixed.slice(1) : fixed;
  const [integer = "0", decimals = "00"] = unsigned.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const isZero = integer === "0" && decimals === "00"; // never show "-0.00"

  return `${negative && !isZero ? "-" : ""}${grouped}.${decimals}`;
}

/** "32000" => "฿32,000.00", "-700" => "-฿700.00" */
export function formatMoney(value: string): string {
  const number = formatNumber(value);
  if (number === EMPTY) return EMPTY;

  return number.startsWith("-") ? `-฿${number.slice(1)}` : `฿${number}`;
}

export type MoneySign = "positive" | "negative" | "zero" | "invalid";

/** Sign of the value AS DISPLAYED (so "-0.001" is zero, not negative). */
export function moneySign(value: string): MoneySign {
  const big = parse(value);
  if (big === null) return "invalid";

  const comparison = big.round(2).cmp(0);

  return comparison > 0 ? "positive" : comparison < 0 ? "negative" : "zero";
}
