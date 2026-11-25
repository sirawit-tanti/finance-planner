import { useCallback, useEffect, useRef, useState } from "react";
import type { ZodType } from "zod";
import { ApiError, NetworkError, toFormErrors } from "../../lib/api/errors";
import { useSync } from "./syncContext";

export type QueryView<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  /** savedAt !== null means: not fresh, taken from the local snapshot saved at that time */
  | { status: "ready"; data: T; savedAt: string | null };

interface Options<T> {
  /** identifies the question ("dashboard", "forecast:today:12"): one snapshot per key */
  key: string;
  fetcher: (signal: AbortSignal) => Promise<T>;
  /** a constant (module-level) schema: used to check a snapshot before showing it */
  schema: ZodType<T>;
  dataVersion?: (data: T) => number | null;
}

/** Offline or server down => the snapshot may stand in. A 401 or a validation error must not. */
function mayUseSnapshot(error: unknown): boolean {
  return (
    error instanceof NetworkError ||
    (error instanceof ApiError && error.status >= 500)
  );
}

/**
 * Asks the server; on success keeps a copy in IndexedDB, on a connection problem shows that copy.
 * It waits for the local database (the engine) so a snapshot is never missed because of timing.
 * It reloads after a sync that applied changes, and never recalculates anything itself.
 */
export function useSnapshotQuery<T>(options: Options<T>): {
  view: QueryView<T>;
  reload: () => void;
} {
  const { engine, state: sync } = useSync();
  const { key, schema } = options;
  const fetcherRef = useRef(options.fetcher);
  const versionRef = useRef(options.dataVersion);
  const [attempt, setAttempt] = useState(0);
  const [stored, setStored] = useState<{
    key: string;
    view: QueryView<T>;
  } | null>(null);

  useEffect(() => {
    fetcherRef.current = options.fetcher;
    versionRef.current = options.dataVersion;
  });

  const syncedToken =
    sync.lastRun !== null && sync.lastRun.applied > 0 ? sync.lastRun.id : 0;

  useEffect(() => {
    if (engine === null) return;

    const controller = new AbortController();
    void (async () => {
      try {
        const data = await fetcherRef.current(controller.signal);
        if (controller.signal.aborted) return;

        setStored({ key, view: { status: "ready", data, savedAt: null } });
        engine.store
          .saveSnapshot(key, data, versionRef.current?.(data) ?? null)
          .catch(() => undefined);
      } catch (error) {
        if (controller.signal.aborted) return;

        if (mayUseSnapshot(error)) {
          const snapshot = await engine.store
            .getSnapshot(key)
            .catch(() => undefined);
          if (controller.signal.aborted) return;

          const parsed = snapshot ? schema.safeParse(snapshot.payload) : null;
          if (snapshot && parsed?.success) {
            setStored({
              key,
              view: {
                status: "ready",
                data: parsed.data,
                savedAt: snapshot.savedAt,
              },
            });

            return;
          }
        }
        setStored({
          key,
          view: {
            status: "error",
            message: toFormErrors(error).message ?? "โหลดข้อมูลไม่สำเร็จ",
          },
        });
      }
    })();

    return () => controller.abort();
  }, [engine, key, schema, attempt, syncedToken]);

  const reload = useCallback(() => {
    // Show "loading" again only after an error; fresh data stays on screen while it refreshes.
    setStored((current) =>
      current && current.view.status === "error"
        ? { key: current.key, view: { status: "loading" } }
        : current,
    );
    setAttempt((n) => n + 1);
  }, []);

  const view: QueryView<T> =
    stored !== null && stored.key === key ? stored.view : { status: "loading" };

  return { view, reload };
}
