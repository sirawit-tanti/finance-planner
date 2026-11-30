import { Download, Upload } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { TextField } from "../../components/ui/TextField";
import { errorText } from "../../lib/api/errorText";
import { saveBlob } from "../../lib/api/download";
import { formatDateTime } from "../../lib/format/datetime";
import { todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { useSync } from "../sync/syncContext";
import { fetchBackup, restoreBackup } from "./api";

export const CONFIRM_WORD = "กู้คืน";

const LABELS: Record<string, string> = {
  accounts: "บัญชี",
  categories: "หมวดหมู่",
  credit_cards: "บัตรเครดิต",
  credit_card_statements: "บิลบัตรเครดิต",
  installment_plans: "แผนผ่อน",
  installment_schedule_items: "งวดผ่อน",
  installment_payments: "การชำระผ่อน",
  income_sources: "รายรับประจำ",
  recurring_expenses: "รายจ่ายประจำ",
  recurring_overrides: "การปรับรายรอบ",
  planned_items: "รายการล่วงหน้า",
  transactions: "รายการรับ-จ่าย",
  credit_card_payments: "การชำระบัตร",
  savings_goals: "เป้าหมายออม",
  savings_contributions: "การออมเงิน",
  budgets: "งบประมาณ",
};

const backupShape = z.object({
  schema_version: z.literal(1),
  checksum: z.string(),
  exported_at: z.string().optional(),
  tables: z.record(z.string(), z.array(z.unknown())),
});

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("อ่านไฟล์ไม่ได้"));
    reader.readAsText(file);
  });
}

function downloadBackup(data: Record<string, unknown>): void {
  saveBlob(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    `finance-backup_${todayBangkok()}.json`,
  );
}

interface Loaded {
  name: string;
  raw: unknown;
  exportedAt: string | null;
  counts: [string, number][];
}

export function DataSection() {
  const { engine, state } = useSync();
  const online = useOnlineStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [confirm, setConfirm] = useState("");
  const unsynced = state.pending + state.failed;

  async function backupNow() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      downloadBackup(await fetchBackup());
      setMessage(
        "ดาวน์โหลดไฟล์สำรองแล้ว เก็บไว้ในที่ปลอดภัย (ไฟล์มีข้อมูลการเงินทั้งหมดของคุณ)",
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function pick(file: File | undefined) {
    setLoaded(null);
    setConfirm("");
    setError(null);
    setMessage(null);
    if (file === undefined) return;

    try {
      const raw: unknown = JSON.parse(await readText(file));
      const parsed = backupShape.safeParse(raw);
      if (!parsed.success)
        throw new Error(
          "ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้ หรือเป็นเวอร์ชันที่ไม่รองรับ",
        );

      setLoaded({
        name: file.name,
        raw,
        exportedAt: parsed.data.exported_at ?? null,
        counts: Object.entries(parsed.data.tables).map(
          ([table, rows]) => [table, rows.length] as [string, number],
        ),
      });
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "ไฟล์ไม่ใช่ JSON ที่ถูกต้อง"
          : e instanceof Error
            ? e.message
            : "อ่านไฟล์ไม่ได้",
      );
    }
  }

  async function restore() {
    if (loaded === null) return;

    setBusy(true);
    setError(null);
    try {
      // Safety copy of what exists NOW, before anything is replaced. If it fails, nothing is touched.
      downloadBackup(await fetchBackup());
      await restoreBackup(loaded.raw);
      await engine?.syncNow();
      setLoaded(null);
      setConfirm("");
      setMessage(
        "กู้คืนข้อมูลเรียบร้อยแล้ว ไฟล์สำรองของข้อมูลเดิมถูกดาวน์โหลดไว้ให้ก่อนกู้คืน",
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const canRestore =
    loaded !== null &&
    online &&
    unsynced === 0 &&
    confirm.trim() === CONFIRM_WORD;

  return (
    <Card title="สำรองและกู้คืนข้อมูล">
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            ไฟล์ JSON เก็บข้อมูลทั้งหมดของคุณ (บัญชี รายการ บัตร ผ่อน เป้าหมาย
            งบ ฯลฯ) ใช้กู้คืนได้ครบ
          </p>
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => void backupNow()}
            loading={busy && loaded === null}
            disabled={!online}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            ดาวน์โหลดไฟล์สำรอง
          </Button>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="font-medium">กู้คืนจากไฟล์สำรอง</h3>
          <p className="text-sm text-red-700 dark:text-red-300">
            การกู้คืนจะ <strong>แทนที่ข้อมูลทั้งหมดในบัญชีนี้</strong>{" "}
            ด้วยข้อมูลในไฟล์ (ข้อมูลที่เพิ่มหลังวันที่สำรองจะหายไป)
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Upload className="h-4 w-4" aria-hidden="true" />
            เลือกไฟล์สำรอง
            <input
              type="file"
              accept="application/json,.json"
              aria-label="เลือกไฟล์สำรอง"
              className="sr-only"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>

          {loaded ? (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-sm font-medium">
                {loaded.name}
                {loaded.exportedAt
                  ? ` · สำรองเมื่อ ${formatDateTime(loaded.exportedAt)}`
                  : ""}
              </p>
              <ul
                aria-label="ข้อมูลในไฟล์"
                className="grid grid-cols-2 gap-x-4 text-sm sm:grid-cols-3"
              >
                {loaded.counts
                  .filter(([, n]) => n > 0)
                  .map(([table, n]) => (
                    <li key={table}>
                      {LABELS[table] ?? table} {n}
                    </li>
                  ))}
              </ul>
              {unsynced > 0 ? (
                <p
                  role="alert"
                  className="text-sm text-amber-700 dark:text-amber-400"
                >
                  ยังมี {unsynced} รายการที่ยังไม่ได้ซิงค์ ต้องซิงค์ให้เสร็จ
                  (หรือจัดการความขัดแย้ง) ก่อนกู้คืน
                </p>
              ) : null}
              <TextField
                label={`พิมพ์ "${CONFIRM_WORD}" เพื่อยืนยัน`}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <Button
                onClick={() => void restore()}
                loading={busy}
                disabled={!canRestore}
              >
                กู้คืนข้อมูล
              </Button>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ระบบจะดาวน์โหลดไฟล์สำรองของข้อมูลปัจจุบันให้อัตโนมัติก่อนกู้คืน
              </p>
            </div>
          ) : null}
        </div>

        {!online ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ การสำรองและกู้คืนต้องเชื่อมต่ออินเทอร์เน็ต
          </p>
        ) : null}
        {message ? (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
          >
            {message}
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
