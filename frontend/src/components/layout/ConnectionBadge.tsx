import {
  CloudUpload,
  RefreshCw,
  TriangleAlert,
  Wifi,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useSync } from "../../features/sync/syncContext";
import type { SyncState } from "../../lib/sync/engine";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";

type Tone = "ok" | "warn" | "bad";

interface Badge {
  label: string;
  tone: Tone;
  Icon: LucideIcon;
  spin?: boolean;
  to?: string;
}

const DOT: Record<Tone, string> = {
  ok: "text-emerald-600 dark:text-emerald-400",
  warn: "text-amber-600 dark:text-amber-400",
  bad: "text-red-600 dark:text-red-400",
};

/** Most important thing first: a conflict needs the user, then connectivity, then progress. */
function badgeFor(online: boolean, state: SyncState): Badge {
  if (state.failed > 0) {
    return {
      label: `ต้องตรวจสอบ ${state.failed}`,
      tone: "bad",
      Icon: TriangleAlert,
      to: "/sync-issues",
    };
  }
  if (!online) {
    return {
      label:
        state.pending > 0 ? `ออฟไลน์ · รอซิงค์ ${state.pending}` : "ออฟไลน์",
      tone: "warn",
      Icon: WifiOff,
    };
  }
  if (state.status === "syncing")
    return { label: "กำลังซิงค์", tone: "ok", Icon: RefreshCw, spin: true };
  if (state.status === "error")
    return { label: "ซิงค์ไม่สำเร็จ", tone: "warn", Icon: TriangleAlert };
  if (state.pending > 0)
    return {
      label: `รอซิงค์ ${state.pending}`,
      tone: "warn",
      Icon: CloudUpload,
    };

  return { label: "ออนไลน์", tone: "ok", Icon: Wifi };
}

export function ConnectionBadge() {
  const online = useOnlineStatus();
  const { state } = useSync();
  const badge = badgeFor(online, state);
  const classes =
    "inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300";
  const content = (
    <>
      <badge.Icon
        className={`h-3.5 w-3.5 ${DOT[badge.tone]} ${badge.spin ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      {badge.label}
    </>
  );

  return (
    <span role="status">
      {badge.to ? (
        <Link to={badge.to} className={classes}>
          {content}
        </Link>
      ) : (
        <span className={classes}>{content}</span>
      )}
    </span>
  );
}
