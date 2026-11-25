import { CircleCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useSync } from "./syncContext";

interface Toast {
  id: number;
  text: string;
  tone: "ok" | "warn" | "error";
}

/** Tells the user when a sync finished or failed (requirement: sync success / error notifications). */
export function SyncToast() {
  const { state } = useSync();
  const run = state.lastRun;
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    if (run === null) return;

    const next: Toast =
      run.error !== null
        ? { id: run.id, tone: "error", text: `ซิงค์ไม่สำเร็จ: ${run.error}` }
        : run.failed > 0
          ? {
              id: run.id,
              tone: "warn",
              text: `ซิงค์แล้ว ${run.applied} รายการ มี ${run.failed} รายการที่ต้องตรวจสอบ`,
            }
          : {
              id: run.id,
              tone: "ok",
              text: `ซิงค์สำเร็จ ${run.applied} รายการ`,
            };

    setToast(next);
    const timer = window.setTimeout(() => setToast(null), 4000);

    return () => window.clearTimeout(timer);
  }, [run]);

  const tones = {
    ok: "bg-emerald-600 text-white",
    warn: "bg-amber-600 text-white",
    error: "bg-red-600 text-white",
  } as const;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6"
    >
      {toast ? (
        <p
          className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-2 text-sm shadow-lg ${tones[toast.tone]}`}
        >
          {toast.tone === "ok" ? (
            <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {toast.text}
        </p>
      ) : null}
    </div>
  );
}
