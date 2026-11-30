import { useSyncExternalStore } from "react";

export type YearEra = "BE" | "CE";

// One app-wide setting (Settings > locale_year). Dates are always stored as Gregorian; this only picks the display.
let current: YearEra = "BE";
const listeners = new Set<() => void>();

export function getEra(): YearEra {
  return current;
}

export function setEra(next: YearEra): void {
  if (next === current) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

export function subscribeEra(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function useEra(): YearEra {
  return useSyncExternalStore(subscribeEra, getEra, getEra);
}
