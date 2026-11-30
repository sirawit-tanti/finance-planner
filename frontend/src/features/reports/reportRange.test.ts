import { describe, expect, it } from "vitest";
import {
  monthsBetween,
  presetRange,
  shiftMonth,
  validateRange,
} from "./reportRange";

describe("reportRange", () => {
  it("shifts months across year ends", () => {
    expect(shiftMonth("2026-11", -5)).toBe("2026-06");
    expect(shiftMonth("2026-02", -3)).toBe("2025-11");
    expect(shiftMonth("2026-11", 2)).toBe("2027-01");
  });

  it("a preset is the last N months including this one", () => {
    expect(presetRange(6, "2026-11-19")).toEqual({
      from: "2026-06",
      to: "2026-11",
    });
    expect(presetRange(12, "2026-11-19")).toEqual({
      from: "2025-12",
      to: "2026-11",
    });
    expect(monthsBetween("2025-12", "2026-11")).toBe(12);
  });

  it("validates each field and the length", () => {
    expect(validateRange("2026-06", "2026-11")).toEqual({
      ok: true,
      value: { from: "2026-06", to: "2026-11" },
    });
    expect(validateRange("", "2026-11").ok).toBe(false);
    expect(validateRange("2026-11", "2026-06")).toMatchObject({
      ok: false,
      errors: { to: expect.any(String) },
    });
    expect(validateRange("2023-11", "2026-11").ok).toBe(false); // 37 months
    expect(validateRange("2023-12", "2026-11").ok).toBe(true); // 36 months
  });
});
