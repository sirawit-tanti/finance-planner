import { useSyncExternalStore } from "react";

interface SwState {
  /** a new version is downloaded and waiting */
  needRefresh: boolean;
  /** the app shell is cached: the app can open offline */
  offlineReady: boolean;
}

export type Register = (options: {
  immediate?: boolean;
  onNeedRefresh?: () => void;
  onOfflineReady?: () => void;
  onRegisteredSW?: (
    url: string,
    registration: ServiceWorkerRegistration | undefined,
  ) => void;
}) => (reloadPage?: boolean) => Promise<void>;

const CHECK_EVERY_MS = 60 * 60 * 1000;
const INITIAL: SwState = { needRefresh: false, offlineReady: false };

let state: SwState = INITIAL;
let updater: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<SwState>): void {
  state = { ...state, ...next };
  for (const listener of [...listeners]) listener();
}

/** Called once from main.tsx with `registerSW`. Events can fire before React mounts, so state lives here. */
export function initServiceWorker(register: Register): void {
  updater = register({
    immediate: true,
    onNeedRefresh: () => set({ needRefresh: true }),
    onOfflineReady: () => set({ offlineReady: true }),
    onRegisteredSW: (_url, registration) => {
      // Look for a new version every hour while the app stays open.
      if (registration)
        window.setInterval(
          () => void registration.update().catch(() => undefined),
          CHECK_EVERY_MS,
        );
    },
  });
}

/** Activates the waiting version and reloads. Only ever called from a button the user pressed. */
export async function applyUpdate(): Promise<void> {
  await updater?.(true);
}

export function dismissOfflineReady(): void {
  set({ offlineReady: false });
}

export function resetServiceWorkerForTests(): void {
  state = INITIAL;
  updater = null;
  listeners.clear();
}

export function useServiceWorkerState(): SwState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state,
  );
}
