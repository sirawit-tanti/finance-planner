import { useSyncExternalStore } from "react";

export interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallState {
  deferred: InstallEvent | null;
  installed: boolean;
}

let state: InstallState = { deferred: null, installed: false };
const listeners = new Set<() => void>();

function set(next: Partial<InstallState>): void {
  state = { ...state, ...next };
  for (const listener of [...listeners]) listener();
}

/**
 * The browser fires `beforeinstallprompt` once, early. We keep the event until the user asks to
 * install. Call from main.tsx before React renders. Returns a function that removes the listeners.
 */
export function captureInstallPrompt(win: Window): () => void {
  const onPrompt = (event: Event): void => {
    event.preventDefault(); // hold the prompt back: we show it from our own button
    set({ deferred: event as InstallEvent });
  };
  const onInstalled = (): void => set({ deferred: null, installed: true });

  win.addEventListener("beforeinstallprompt", onPrompt);
  win.addEventListener("appinstalled", onInstalled);

  return () => {
    win.removeEventListener("beforeinstallprompt", onPrompt);
    win.removeEventListener("appinstalled", onInstalled);
  };
}

export async function promptInstall(): Promise<
  "accepted" | "dismissed" | "unavailable"
> {
  const event = state.deferred;
  if (event === null) return "unavailable";

  await event.prompt();
  const { outcome } = await event.userChoice;
  set({ deferred: null, installed: outcome === "accepted" }); // the event can be used only once

  return outcome;
}

export function resetInstallForTests(): void {
  state = { deferred: null, installed: false };
  listeners.clear();
}

export function useInstallState(): InstallState {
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
