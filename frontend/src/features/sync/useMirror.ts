import { useEffect, useState } from "react";
import type { MirrorRecord } from "../../lib/sync/types";
import { useSync } from "./syncContext";

/**
 * Rows of one entity from the local mirror (what the server sent plus the user's unsynced changes).
 * Re-reads whenever the engine says local data may have changed. Deleted rows (tombstones) are
 * hidden unless asked for: a pending delete is needed to work out a balance.
 */
export function useMirror(
  entity: string,
  options: { includeDeleted?: boolean } = {},
): { records: MirrorRecord[]; loaded: boolean } {
  const { engine, state } = useSync();
  const includeDeleted = options.includeDeleted === true;
  const tick = state.tick;
  const [result, setResult] = useState<{
    records: MirrorRecord[];
    loaded: boolean;
  }>({ records: [], loaded: false });

  useEffect(() => {
    if (engine === null) return;

    let cancelled = false;
    engine.store
      .listRecords(entity, { includeDeleted })
      .then((records) => {
        if (!cancelled) setResult({ records, loaded: true });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [engine, entity, includeDeleted, tick]);

  return result;
}
