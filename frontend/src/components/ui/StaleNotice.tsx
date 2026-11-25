import { CloudOff, Info } from "lucide-react";
import { formatDateTime } from "../../lib/format/datetime";

interface Props {
  /** set when the figures come from the local snapshot instead of the server */
  savedAt: string | null;
  /** changes waiting to be synced (not in the server's figures yet) */
  pending: number;
}

export function StaleNotice({ savedAt, pending }: Props) {
  if (savedAt === null && pending === 0) return null;

  return (
    <div className="space-y-2">
      {savedAt !== null ? (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          แสดงข้อมูลที่บันทึกไว้ในเครื่อง ณ {formatDateTime(savedAt)}{" "}
          เพราะเชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตัวเลขไม่ได้คำนวณใหม่ในเครื่อง
        </p>
      ) : null}
      {pending > 0 ? (
        <p className="flex items-start gap-2 rounded-lg bg-sky-50 p-3 text-sm text-sky-800 dark:bg-sky-950 dark:text-sky-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          มี {pending} รายการที่ยังไม่ได้ซิงค์ ยังไม่รวมในตัวเลขด้านล่าง
        </p>
      ) : null}
    </div>
  );
}
