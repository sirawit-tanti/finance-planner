import { CircleCheck, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { useSync } from "../sync/syncContext";
import {
  applyUpdate,
  dismissOfflineReady,
  useServiceWorkerState,
} from "./useServiceWorker";

/**
 * "A new version is ready" never reloads by itself: a reload in the middle of typing a form would
 * throw the text away. The user chooses when. Unsynced changes are safe either way (IndexedDB).
 */
export function UpdateBanner() {
  const { needRefresh, offlineReady } = useServiceWorkerState();
  const { state } = useSync();
  const [hidden, setHidden] = useState(false);
  const [applying, setApplying] = useState(false);
  const unsynced = state.pending + state.failed;

  async function update() {
    setApplying(true);
    try {
      await applyUpdate();
    } finally {
      setApplying(false);
    }
  }

  if (needRefresh && !hidden) {
    return (
      <div
        role="status"
        className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(0.5rem,env(safe-area-inset-top))]"
      >
        <div className="w-full max-w-lg space-y-2 rounded-xl bg-slate-900 p-3 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          <p className="flex items-center gap-2 font-medium">
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            มีเวอร์ชันใหม่ของแอป
          </p>
          <p className="text-xs opacity-80">
            ถ้ากำลังกรอกฟอร์มอยู่ ให้บันทึกก่อนอัปเดต แอปจะรีโหลดหนึ่งครั้ง
            {unsynced > 0
              ? ` รายการที่ยังไม่ได้ซิงค์ (${unsynced}) ยังอยู่ในเครื่อง ไม่หายเมื่ออัปเดต`
              : ""}
          </p>
          <div className="flex gap-2">
            <Button
              className="bg-white text-slate-900 hover:bg-slate-100 dark:bg-slate-900 dark:text-white"
              loading={applying}
              onClick={() => void update()}
            >
              อัปเดตตอนนี้
            </Button>
            <Button
              variant="ghost"
              className="text-white hover:bg-white/10 dark:text-slate-900"
              onClick={() => setHidden(true)}
              disabled={applying}
            >
              ไว้ทีหลัง
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (offlineReady) {
    return (
      <div
        role="status"
        className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(0.5rem,env(safe-area-inset-top))]"
      >
        <p className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm text-white shadow-lg">
          <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          พร้อมใช้งานออฟไลน์แล้ว
          <button
            type="button"
            onClick={dismissOfflineReady}
            className="ml-2 rounded px-2 underline"
          >
            ปิด
          </button>
        </p>
      </div>
    );
  }

  return null;
}
