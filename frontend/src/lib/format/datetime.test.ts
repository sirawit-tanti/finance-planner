import { describe, expect, it } from "vitest";
import { formatDateTime } from "./datetime";

describe("formatDateTime", () => {
  it("shows Thailand time", () => {
    expect(formatDateTime("2026-11-19T12:05:00+00:00")).toBe(
      "19 พ.ย. 2569 19:05",
    );
    expect(formatDateTime("2026-11-19T12:05:00+00:00", "CE")).toBe(
      "19 พ.ย. 2026 19:05",
    );
  });

  it("rolls over to the next day after 17:00 UTC", () => {
    expect(formatDateTime("2026-11-19T18:30:00Z")).toBe("20 พ.ย. 2569 01:30");
  });

  it("rejects garbage", () => {
    expect(formatDateTime("not a date")).toBe("—");
  });
});
