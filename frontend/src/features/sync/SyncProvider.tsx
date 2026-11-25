import { useEffect, useMemo, useState, type ReactNode } from "react";
import { newId } from "../../lib/sync/id";
import { SyncEngine } from "../../lib/sync/engine";
import { openDefaultStore, type OpenStore } from "../../lib/sync/openStore";
import { httpSyncApi } from "../../lib/sync/syncApi";
import {
  registerBackgroundSync,
  startSyncTriggers,
} from "../../lib/sync/triggers";
import { useAuth } from "../auth/authContext";
import {
  SyncContext,
  useEngineState,
  type SyncContextValue,
} from "./syncContext";

interface Props {
  children: ReactNode;
  /** false in tests: no triggers, nothing talks to the network on its own */
  autoSync?: boolean;
  openStore?: OpenStore;
}

/** One engine per signed-in user. A token that expires keeps the local data (the outbox must not be lost). */
export function SyncProvider({
  children,
  autoSync = true,
  openStore = openDefaultStore,
}: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [engine, setEngine] = useState<SyncEngine | null>(null);

  useEffect(() => {
    if (userId === null) {
      setEngine(null);

      return;
    }

    let cancelled = false;
    let created: SyncEngine | null = null;
    let stopTriggers: (() => void) | null = null;

    void (async () => {
      const { store, persistent } = await openStore(userId);
      if (cancelled) {
        store.close();

        return;
      }

      const instance = new SyncEngine({
        store,
        api: httpSyncApi,
        isOnline: () => navigator.onLine,
        newId,
        persistent,
        onEnqueue: registerBackgroundSync,
      });
      await instance.init();
      if (cancelled) {
        instance.dispose();

        return;
      }

      created = instance;
      setEngine(instance);
      if (autoSync) stopTriggers = startSyncTriggers(instance);
    })();

    return () => {
      cancelled = true;
      stopTriggers?.();
      created?.dispose();
      setEngine(null);
    };
  }, [userId, autoSync, openStore]);

  const state = useEngineState(engine);
  const value = useMemo<SyncContextValue>(
    () => ({ engine, state }),
    [engine, state],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
