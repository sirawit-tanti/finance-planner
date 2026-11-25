import { RefreshCw } from "lucide-react";
import { useSync } from "../../features/sync/syncContext";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";

export function SyncNowButton() {
  const { engine, state } = useSync();
  const online = useOnlineStatus();
  const busy = state.status === "syncing";

  return (
    <button
      type="button"
      onClick={() => engine?.requestSync()}
      disabled={engine === null || !online || busy}
      aria-label="ซิงค์ตอนนี้"
      title="ซิงค์ตอนนี้"
      className="rounded-lg p-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50 dark:hover:bg-slate-800"
    >
      <RefreshCw
        className={`h-5 w-5 ${busy ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
    </button>
  );
}
