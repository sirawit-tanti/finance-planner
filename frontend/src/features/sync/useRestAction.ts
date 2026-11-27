import { useCallback, useState } from "react";
import { errorText } from "../../lib/api/errorText";
import { useSync } from "./syncContext";

/** Runs an online-only write, then syncs so the local mirror catches up. Never throws: the error is a state. */
export function useRestAction() {
  const { engine } = useSync();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (action: () => Promise<void>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await engine?.syncNow();

        return true;
      } catch (e) {
        setError(errorText(e));

        return false;
      } finally {
        setBusy(false);
      }
    },
    [engine],
  );

  return { busy, error, run };
}
