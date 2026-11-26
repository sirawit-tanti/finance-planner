import Big from "big.js";

/**
 * EXACT decimal arithmetic (big.js), never floating point.
 * Used ONLY to show a balance that includes changes not yet synced and to check a form before it
 * is queued. The server recalculates everything and is always the final judge.
 */
function toBig(value: string): Big {
  try {
    return new Big(value);
  } catch {
    return new Big(0);
  }
}

export function moneySum(values: string[]): string {
  return values
    .reduce((total, v) => total.plus(toBig(v)), new Big(0))
    .toFixed(2);
}

export function moneyDiff(a: string, b: string): string {
  return toBig(a).minus(toBig(b)).toFixed(2);
}

export function moneyCmp(a: string, b: string): -1 | 0 | 1 {
  return toBig(a).cmp(toBig(b));
}

/** A negative amount becomes 0.00 (an outstanding balance is never negative). */
export function moneyFloor0(value: string): string {
  const big = toBig(value);

  return big.lt(0) ? "0.00" : big.toFixed(2);
}
