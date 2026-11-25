import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import {
  IDLE_STATE,
  type SyncEngine,
  type SyncState,
} from "../../lib/sync/engine";

export interface SyncContextValue {
  /** null until the local database is open (and for ever when nobody is signed in) */
  engine: SyncEngine | null;
  state: SyncState;
}

export const SyncContext = createContext<SyncContextValue | null>(null);

export function useSync(): SyncContextValue {
  const value = useContext(SyncContext);
  if (value === null)
    throw new Error("useSync must be used inside <SyncProvider>");

  return value;
}

export function useEngineState(engine: SyncEngine | null): SyncState {
  const subscribe = useCallback(
    (onChange: () => void) =>
      engine ? engine.subscribe(onChange) : () => undefined,
    [engine],
  );
  const getSnapshot = useCallback(
    () => (engine ? engine.getState() : IDLE_STATE),
    [engine],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
