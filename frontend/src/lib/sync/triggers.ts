import type { SyncEngine } from "./engine";

/**
 * When to sync: on start, back online, tab visible again, a Background Sync wake-up
 * from the service worker, and every minute while visible (iOS has no Background Sync).
 * Returns a function that removes everything again.
 */
export function startSyncTriggers(
  engine: SyncEngine,
  intervalMs = 60_000,
): () => void {
  const run = (): void => engine.requestSync();
  const onVisible = (): void => {
    if (document.visibilityState === "visible") run();
  };
  const onMessage = (event: MessageEvent): void => {
    const data: unknown = event.data;
    if (
      typeof data === "object" &&
      data !== null &&
      (data as { type?: unknown }).type === "RUN_SYNC"
    )
      run();
  };

  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", onVisible);
  const hasWorker = "serviceWorker" in navigator;
  if (hasWorker) navigator.serviceWorker.addEventListener("message", onMessage);
  const timer = window.setInterval(onVisible, intervalMs);

  run();

  return () => {
    window.removeEventListener("online", run);
    document.removeEventListener("visibilitychange", onVisible);
    if (hasWorker)
      navigator.serviceWorker.removeEventListener("message", onMessage);
    window.clearInterval(timer);
  };
}

type SyncCapableRegistration = ServiceWorkerRegistration & {
  sync?: { register(tag: string): Promise<void> };
};

/** Asks the browser to wake the service worker when the connection is back (Chromium only). */
export function registerBackgroundSync(): void {
  if (!("serviceWorker" in navigator)) return;

  void navigator.serviceWorker.ready
    .then((registration) =>
      (registration as SyncCapableRegistration).sync?.register("sync-outbox"),
    )
    .catch(() => undefined);
}
