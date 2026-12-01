interface StorageManagerLike {
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

export interface StorageInfo {
  usage: number | null;
  quota: number | null;
  /** whether the browser promised not to evict this site's data */
  persisted: boolean | null;
  /** usage / quota, one decimal. Display only. */
  percent: number | null;
}

const EMPTY: StorageInfo = {
  usage: null,
  quota: null,
  persisted: null,
  percent: null,
};

/** Browser storage figures. Anything the browser does not support stays null. Never throws. */
export async function readStorage(
  nav: { storage?: StorageManagerLike } = navigator,
): Promise<StorageInfo> {
  const storage = nav.storage;
  if (!storage) return EMPTY;

  try {
    const estimate = storage.estimate ? await storage.estimate() : {};
    const persisted = storage.persisted ? await storage.persisted() : null;
    const usage = estimate.usage ?? null;
    const quota = estimate.quota ?? null;

    return {
      usage,
      quota,
      persisted,
      percent:
        usage !== null && quota !== null && quota > 0
          ? Math.round((usage / quota) * 1000) / 10
          : null,
    };
  } catch {
    return EMPTY;
  }
}

/** Asks the browser to keep the data (it may refuse silently). */
export async function requestPersist(
  nav: { storage?: StorageManagerLike } = navigator,
): Promise<boolean> {
  try {
    return nav.storage?.persist ? await nav.storage.persist() : false;
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }

  return `${value.toFixed(1)} ${units[unit]}`;
}
