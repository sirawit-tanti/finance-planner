import { useMemo, useState } from "react";
import { Money } from "../../components/ui/Money";
import { Button } from "../../components/ui/Button";
import { formatDate, todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { newId } from "../../lib/sync/id";
import { AccountQuickCreate } from "../reference/AccountQuickCreate";
import { patchStatement } from "../reference/api";
import { CardQuickCreate } from "../reference/CardQuickCreate";
import type { CardRef } from "../reference/refs";
import { useReference } from "../reference/useReference";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import {
  buildStatementViews,
  parsePayment,
  parseStatement,
  type PaymentItem,
  type StatementRow,
} from "./cardData";
import { buildPaymentPayload, type PayValues } from "./payValidation";
import { StatementItem } from "./StatementItem";

const RECENT = 6;

export default function CreditCardsPage() {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const reference = useReference();
  const statementsMirror = useMirror("credit_card_statements");
  const paymentsMirror = useMirror("credit_card_payments", {
    includeDeleted: true,
  });
  const today = todayBangkok();
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});

  const views = useMemo(() => {
    const statements = statementsMirror.records.flatMap((r) => {
      const s = parseStatement(r.data);

      return s ? [s] : [];
    });
    const payments = paymentsMirror.records.flatMap((r): PaymentItem[] => {
      const p = parsePayment(r.data);

      return p ? [{ ...p, dirty: r.dirty, deleted: r.deleted }] : [];
    });

    return buildStatementViews(statements as StatementRow[], payments, today);
  }, [statementsMirror.records, paymentsMirror.records, today]);

  const cards: CardRef[] = reference.cards.filter((c) => c.status === "active");
  const loaded =
    reference.loaded && statementsMirror.loaded && paymentsMirror.loaded;

  async function pay(statementId: string, values: PayValues) {
    if (engine === null)
      throw new Error(
        "ยังเปิดที่เก็บข้อมูลในเครื่องไม่เสร็จ กรุณารอสักครู่แล้วลองใหม่",
      );

    await engine.enqueue({
      entity: "credit_card_payments",
      action: "create",
      entityId: newId(),
      payload: buildPaymentPayload(statementId, values),
    });
  }

  async function deletePayment(paymentId: string) {
    if (engine === null || !window.confirm("ลบการชำระนี้ใช่หรือไม่?")) return;

    setError(null);
    try {
      await engine.enqueue({
        entity: "credit_card_payments",
        action: "delete",
        entityId: paymentId,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    }
  }

  async function saveBill(
    statementId: string,
    body: {
      interest_charged: string;
      fees_charged: string;
      min_payment: string;
    },
  ) {
    await patchStatement(statementId, body);
    await engine?.syncNow();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">บัตรเครดิต</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          รอบบิลสร้างอัตโนมัติจากรายการซื้อ
          ดอกเบี้ยและค่าธรรมเนียมกรอกจากใบแจ้งหนี้ของธนาคาร ระบบไม่คิดเอง
        </p>
      </header>

      {!loaded ? <p>กำลังโหลดข้อมูล...</p> : null}
      {loaded && reference.accounts.length === 0 ? (
        <AccountQuickCreate />
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      {loaded && cards.length === 0 && reference.accounts.length > 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ยังไม่มีบัตรเครดิต
        </p>
      ) : null}

      {loaded
        ? cards.map((card) => {
            const own = views.filter((v) => v.cardId === card.id);
            const expanded = showAll[card.id] === true;
            const shown = expanded ? own : own.slice(0, RECENT);

            return (
              <section
                key={card.id}
                aria-label={card.name}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <h2 className="text-lg font-semibold">{card.name}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {card.bank} · วงเงิน <Money value={card.limit} /> ·
                    ตัดรอบวันที่ {card.statementDay} · ครบกำหนดวันที่{" "}
                    {card.dueDay}
                  </p>
                </div>

                {own.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    ยังไม่มีรอบบิล
                    รอบบิลจะถูกสร้างเมื่อบันทึกรายการซื้อด้วยบัตรนี้ (เมนู
                    "รายการ")
                  </p>
                ) : (
                  <ul
                    aria-label={`รอบบิลของ ${card.name}`}
                    className="space-y-3"
                  >
                    {shown.map((view) => (
                      <StatementItem
                        key={view.id}
                        view={view}
                        card={card}
                        accounts={reference.accounts}
                        today={today}
                        online={online}
                        onPay={pay}
                        onDeletePayment={deletePayment}
                        onSaveBill={saveBill}
                      />
                    ))}
                  </ul>
                )}
                {own.length > RECENT ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setShowAll((s) => ({ ...s, [card.id]: !expanded }))
                    }
                  >
                    {expanded
                      ? "แสดงเฉพาะรอบล่าสุด"
                      : `แสดงทั้งหมด (${own.length} รอบ)`}
                  </Button>
                ) : null}
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  ข้อมูล ณ {formatDate(today)}
                </p>
              </section>
            );
          })
        : null}

      {loaded && reference.accounts.length > 0 ? (
        <CardQuickCreate accounts={reference.accounts} />
      ) : null}
    </div>
  );
}
