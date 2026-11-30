import { useEffect } from "react";
import { setEra } from "../../lib/format/era";
import { useSync } from "../sync/syncContext";

/** Applies the saved year display (BE/CE) from the last settings the server sent (works offline). */
export function EraSync() {
  const { engine, state } = useSync();
  const tick = state.tick;

  useEffect(() => {
    if (engine === null) return;

    let cancelled = false;
    engine.store
      .getMeta("settings")
      .then((settings) => {
        if (cancelled || typeof settings !== "object" || settings === null)
          return;
        const era = (settings as Record<string, unknown>).locale_year;
        if (era === "BE" || era === "CE") setEra(era);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [engine, tick]);

  return null;
}
