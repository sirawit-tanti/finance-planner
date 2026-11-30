import { describe, expect, it, vi } from "vitest";
import { formatDate, formatMonth } from "./date";
import { getEra, setEra, subscribeEra } from "./era";

describe("era", () => {
  it("defaults to Buddhist Era and switches every date display", () => {
    expect(getEra()).toBe("BE");
    expect(formatDate("2026-11-19")).toBe("19 พ.ย. 2569");

    setEra("CE");

    expect(formatDate("2026-11-19")).toBe("19 พ.ย. 2026");
    expect(formatMonth("2026-11")).toBe("พ.ย. 2026");
  });

  it("an explicit era still wins, and listeners hear about a change once", () => {
    const listener = vi.fn();
    const off = subscribeEra(listener);

    setEra("CE");
    setEra("CE");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(formatDate("2026-11-19", "BE")).toBe("19 พ.ย. 2569");

    off();
    setEra("BE");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
