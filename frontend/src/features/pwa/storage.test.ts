import { describe, expect, it } from "vitest";
import { formatBytes, readStorage, requestPersist } from "./storage";

describe("readStorage", () => {
  it("reads usage, quota, persistence and the percentage", async () => {
    const info = await readStorage({
      storage: {
        estimate: async () => ({ usage: 5_000_000, quota: 100_000_000 }),
        persisted: async () => true,
      },
    });

    expect(info).toEqual({
      usage: 5_000_000,
      quota: 100_000_000,
      persisted: true,
      percent: 5,
    });
  });

  it("is all null when the browser has no storage API or it fails", async () => {
    const none = { usage: null, quota: null, persisted: null, percent: null };

    expect(await readStorage({})).toEqual(none);
    expect(
      await readStorage({
        storage: {
          estimate: async () => {
            throw new Error("x");
          },
        },
      }),
    ).toEqual(none);
  });
});

describe("requestPersist", () => {
  it("returns what the browser answers, and false when unsupported", async () => {
    expect(
      await requestPersist({ storage: { persist: async () => true } }),
    ).toBe(true);
    expect(await requestPersist({})).toBe(false);
  });
});

describe("formatBytes", () => {
  it("uses the largest sensible unit", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(5_000_000)).toBe("4.8 MB");
    expect(formatBytes(2 * 1024 ** 3)).toBe("2.0 GB");
  });
});
