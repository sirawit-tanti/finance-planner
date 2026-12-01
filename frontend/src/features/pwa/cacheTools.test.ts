import { describe, expect, it } from "vitest";
import {
  apiCacheEntries,
  clearAppCaches,
  isAppShellCache,
  listAppCaches,
} from "./cacheTools";

function fakeCaches(data: Record<string, string[]>): CacheStorage {
  return {
    keys: async () => Object.keys(data),
    delete: async (name: string) => {
      const had = name in data;
      delete data[name];

      return had;
    },
    open: async (name: string) => ({
      keys: async () => (data[name] ?? []).map((url) => ({ url })),
    }),
  } as unknown as CacheStorage;
}

const SHELL = "workbox-precache-v2-http://localhost:5173/";

describe("cacheTools", () => {
  it("recognises the workbox caches only", () => {
    expect(isAppShellCache(SHELL)).toBe(true);
    expect(isAppShellCache("other-app-cache")).toBe(false);
  });

  it("clearing removes only the app shell cache", async () => {
    const data = {
      [SHELL]: ["http://localhost:5173/index.html"],
      "other-app-cache": ["http://x/y"],
    };
    const caches = fakeCaches(data);

    expect(await listAppCaches(caches)).toEqual([SHELL]);
    expect(await clearAppCaches(caches)).toBe(1);
    expect(Object.keys(data)).toEqual(["other-app-cache"]);
    expect(await clearAppCaches(caches)).toBe(0);
  });

  it("counts cached API responses across every cache", async () => {
    const caches = fakeCaches({
      [SHELL]: ["http://localhost:5173/index.html"],
      leak: [
        "http://localhost:8000/api/dashboard",
        "http://localhost:8000/api/forecast",
        "http://x/logo.png",
      ],
    });

    expect(await apiCacheEntries(caches)).toBe(2);
  });
});
