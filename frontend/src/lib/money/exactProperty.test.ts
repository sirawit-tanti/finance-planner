import { describe, expect, it } from "vitest";
import { formatNumber } from "../format/money";
import {
  moneyCeilDiv,
  moneyCmp,
  moneyDiff,
  moneyPercent,
  moneySum,
} from "./exact";

// A second, independent way to do the arithmetic: whole satang as BigInt. Any disagreement is a bug.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// function toCents(text: string): bigint {
//   const negative = text.startsWith("-");
//   const [whole = "0", fraction = ""] = text.replace("-", "").split(".");
//   const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));

//   return negative ? -cents : cents;
// }

function fromCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;

  return `${negative ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}

function group(whole: string): string {
  let out = "";
  for (let i = 0; i < whole.length; i++) {
    if (i > 0 && (whole.length - i) % 3 === 0) out += ",";
    out += whole[i];
  }

  return out;
}

const randomCents = (r: () => number): bigint =>
  BigInt(Math.floor(r() * 4_000_000_000)) - 2_000_000_000n;
const positiveCents = (r: () => number): bigint =>
  BigInt(Math.floor(r() * 2_000_000_000)) + 1n;

describe("exact money arithmetic against a BigInt oracle", () => {
  const r = mulberry32(20261201);

  it("sums, differences and comparisons are exact for 500 random inputs", () => {
    for (let i = 0; i < 500; i++) {
      const values = [
        randomCents(r),
        randomCents(r),
        randomCents(r),
        randomCents(r),
        randomCents(r),
      ];

      expect(moneySum(values.map(fromCents))).toBe(
        fromCents(values.reduce((a, b) => a + b, 0n)),
      );
      expect(moneyDiff(fromCents(values[0]!), fromCents(values[1]!))).toBe(
        fromCents(values[0]! - values[1]!),
      );
      const expected =
        values[0]! > values[1]! ? 1 : values[0]! < values[1]! ? -1 : 0;
      expect(moneyCmp(fromCents(values[0]!), fromCents(values[1]!))).toBe(
        expected,
      );
    }
  });

  it('a value minus itself is exactly 0.00 (never "-0.00")', () => {
    for (let i = 0; i < 100; i++) {
      const text = fromCents(randomCents(r));

      expect(moneyDiff(text, text)).toBe("0.00");
    }
  });

  it("display formatting groups thousands and keeps two decimals for 500 random values", () => {
    for (let i = 0; i < 500; i++) {
      const cents = randomCents(r);
      const abs = cents < 0n ? -cents : cents;
      const expected = `${cents < 0n ? "-" : ""}${group((abs / 100n).toString())}.${(abs % 100n).toString().padStart(2, "0")}`;

      expect(formatNumber(fromCents(cents))).toBe(expected);
    }
  });

  it("percentages round half-up like the server (300 random pairs)", () => {
    for (let i = 0; i < 300; i++) {
      const part = positiveCents(r);
      const total = positiveCents(r);
      const expected = fromCents((part * 10000n * 2n + total) / (2n * total));

      expect(moneyPercent(fromCents(part), fromCents(total))).toBe(expected);
    }
  });

  it('"months to go" rounds up (300 random pairs)', () => {
    for (let i = 0; i < 300; i++) {
      const missing = positiveCents(r);
      const monthly = positiveCents(r);
      const expected = Number((missing + monthly - 1n) / monthly);

      expect(moneyCeilDiv(fromCents(missing), fromCents(monthly))).toBe(
        expected,
      );
    }
  });
});
