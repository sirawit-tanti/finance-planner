import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { canResend } from "../../lib/sync/localStore";
import type { OutboxOp, Row } from "../../lib/sync/types";
import type { ResolveAction } from "../../lib/sync/engine";
import { useSync } from "./syncContext";

const ENTITY_LABEL: Record<string, string> = {
  transactions: "รายการรับ-จ่าย",
  credit_card_payments: "ชำระบัตรเครดิต",
  savings_contributions: "เงินออม",
};
const ACTION_LABEL = {
  create: "เพิ่ม",
  update: "แก้ไข",
  delete: "ลบ",
} as const;

function Side({
  title,
  row,
  removed,
}: {
  title: string;
  row: Row | null | undefined;
  removed?: boolean;
}) {
  const name = typeof row?.name === "string" ? row.name : null;
  const amount = typeof row?.amount === "string" ? row.amount : null;
  const deletedOnServer = row?.deleted_at != null;

  return (
    <div className="space-y-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
      <p className="text-xs text-slate-500 dark:text-slate-400">{title}</p>
      {removed || deletedOnServer ? (
        <p className="text-sm font-medium">ถูกลบแล้ว</p>
      ) : null}
      {name ? <p className="text-sm font-medium">{name}</p> : null}
      {amount ? (
        <p className="text-lg font-semibold">
          <Money value={amount} />
        </p>
      ) : null}
      {!row && !removed ? <p className="text-sm text-slate-500">—</p> : null}
    </div>
  );
}

export default function SyncIssuesPage() {
  const { engine, state } = useSync();
  const [ops, setOps] = useState<OutboxOp[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (engine === null) return;

    let cancelled = false;
    engine
      .listFailed()
      .then((list) => {
        if (!cancelled) setOps(list);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [engine, state.failed]);

  async function act(op: OutboxOp, action: ResolveAction) {
    if (engine === null) return;

    setBusy(op.seq);
    setError(null);
    try {
      await engine.resolve(op.seq, action);
      setOps(await engine.listFailed());
    } catch (e) {
      setError(e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">ตรวจสอบความขัดแย้ง</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          รายการที่ Server ไม่รับ ข้อมูลบน Server เป็นฉบับหลักเสมอ
          คุณเลือกได้ว่าจะใช้ฉบับไหน
        </p>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      {ops.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ไม่มีรายการที่ต้องตรวจสอบ
        </p>
      ) : null}

      {ops.map((op) => {
        const mine =
          op.action === "delete" ? (op.previous?.data ?? null) : op.payload;
        const errors = Object.values(op.result?.errors ?? {}).flat();

        return (
          <section
            key={op.seq}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h2 className="font-medium">
                {ACTION_LABEL[op.action]}
                {ENTITY_LABEL[op.entity] ?? op.entity}
              </h2>
              <p className="text-sm text-amber-700 dark:text-amber-400">
                {op.result?.message ?? "ทำรายการไม่สำเร็จ"}
              </p>
              {errors.length > 0 ? (
                <ul className="mt-1 list-disc pl-5 text-sm text-red-700 dark:text-red-300">
                  {errors.map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Side
                title="ของคุณ"
                row={mine}
                removed={op.action === "delete"}
              />
              {op.status === "conflict" ? (
                <Side title="บน Server" row={op.result?.serverRow} />
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {op.status === "conflict" ? (
                <Button
                  onClick={() => act(op, "useServer")}
                  loading={busy === op.seq}
                >
                  ใช้ของ Server
                </Button>
              ) : null}
              {canResend(op) ? (
                <Button
                  variant="secondary"
                  onClick={() => act(op, "resend")}
                  disabled={busy === op.seq}
                >
                  ส่งการแก้ไขของฉันใหม่
                </Button>
              ) : null}
              {op.status === "rejected" ? (
                <Button
                  variant="secondary"
                  onClick={() => act(op, "discard")}
                  loading={busy === op.seq}
                >
                  ทิ้งการแก้ไขของฉัน
                </Button>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
