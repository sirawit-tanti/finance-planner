type CachesLike = Pick<CacheStorage, "keys" | "delete" | "open">;

/** Workbox names its caches "workbox-precache-v2-<origin>". Other caches on this origin are not ours to delete. */
export function isAppShellCache(name: string): boolean {
  return name.startsWith("workbox-") || name.includes("precache");
}

export async function listAppCaches(caches: CachesLike): Promise<string[]> {
  return (await caches.keys()).filter(isAppShellCache);
}

/** Deletes the app-shell caches. Returns how many were removed. IndexedDB is never touched. */
export async function clearAppCaches(caches: CachesLike): Promise<number> {
  let removed = 0;
  for (const name of await listAppCaches(caches)) {
    if (await caches.delete(name)) removed++;
  }

  return removed;
}

/**
 * How many cached responses came from the API. Must be 0: financial data lives in IndexedDB only,
 * never in the browser cache (a project rule), so anything here is a mistake worth showing.
 */
export async function apiCacheEntries(caches: CachesLike): Promise<number> {
  let count = 0;
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    count += (await cache.keys()).filter((request) =>
      request.url.includes("/api/"),
    ).length;
  }

  return count;
}
