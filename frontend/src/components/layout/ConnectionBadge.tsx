import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";

export function ConnectionBadge() {
  const online = useOnlineStatus();

  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-amber-500"}`}
      />
      {online ? "ออนไลน์" : "ออฟไลน์"}
    </span>
  );
}
