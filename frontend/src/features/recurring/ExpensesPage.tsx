import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { createRecord, deleteRecord, updateRecord } from "../../lib/api/crud";
import { formatDate, todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { newId } from "../../lib/sync/id";
import { BudgetsSection } from "../budgets/BudgetsSection";
import { PlannedSection } from "../planned/PlannedSection";
import { AccountQuickCreate } from "../reference/AccountQuickCreate";
import { useReference } from "../reference/useReference";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import { useRestAction } from "../sync/useRestAction";
import { ExpenseRuleForm } from "./ExpenseRuleForm";
import {
  expenseBody,
  expenseInitial,
  PAYMENT_METHODS,
  type ExpenseFormValues,
} from "./forms";
import { buildOccurrenceItems, describeSchedule } from "./occurrences";
import { OccurrenceList } from "./OccurrenceList";
import {
  overridesByRule,
  parseExpenseRule,
  settledByRule,
  toSchedule,
  type ExpenseRule,
} from "./rows";
import { RuleCard } from "./RuleCard";
import { expenseSettlementPayload } from "./settlement";

const PATH = "/api/recurring-expenses";
const NO_ENGINE =
  "ยังเปิดที่เก็บข้อมูลในเครื่องไม่เสร็จ กรุณารอสักครู่แล้วลองใหม่";

export default function ExpensesPage() {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const reference = useReference();
  const rulesMirror = useMirror("recurring_expenses");
  const txMirror = useMirror("transactions");
  const overridesMirror = useMirror("recurring_overrides");
  const { busy, error, run } = useRestAction();
  const today = todayBangkok();
  const [editing, setEditing] = useState<"new" | ExpenseRule | null>(null);

  const rules = useMemo(
    () =>
      rulesMirror.records
        .flatMap((r) => {
          const rule = parseExpenseRule(r);

          return rule ? [rule] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name, "th")),
    [rulesMirror.records],
  );
  const settled = useMemo(
    () => settledByRule(txMirror.records, "recurring_expense_id"),
    [txMirror.records],
  );
  const overrides = useMemo(
    () => overridesByRule(overridesMirror.records, "expense"),
    [overridesMirror.records],
  );
  const categoryName = useMemo(
    () => new Map(reference.categories.map((c) => [c.id, c.name])),
    [reference.categories],
  );
  const loaded =
    rulesMirror.loaded &&
    txMirror.loaded &&
    overridesMirror.loaded &&
    reference.loaded;
  const defaultCard =
    reference.cards.find((c) => c.status === "active")?.id ?? "";

  async function save(values: ExpenseFormValues) {
    const target = editing !== null && editing !== "new" ? editing : null;
    const body = expenseBody(values);
    const ok = await run(() =>
      target ? updateRecord(PATH, target.id, body) : createRecord(PATH, body),
    );
    if (ok) setEditing(null);
  }

  async function record(
    rule: ExpenseRule,
    date: string,
    amount: string,
    txnDate: string,
  ) {
    if (engine === null) throw new Error(NO_ENGINE);

    await engine.enqueue({
      entity: "transactions",
      action: "create",
      entityId: newId(),
      payload: expenseSettlementPayload(rule, date, txnDate, amount),
    });
  }

  async function override(
    rule: ExpenseRule,
    date: string,
    amount: string | null,
    skipped: boolean,
  ) {
    await run(() =>
      createRecord("/api/recurring-overrides", {
        source_type: "expense",
        source_id: rule.id,
        occurrence_date: date,
        override_amount: amount,
        is_skipped: skipped,
      }),
    );
  }

  async function clearOverride(id: string) {
    await run(() => deleteRecord("/api/recurring-overrides", id));
  }

  function toggle(rule: ExpenseRule) {
    void run(() =>
      updateRecord(
        PATH,
        rule.id,
        expenseBody({
          ...expenseInitial(rule, "", defaultCard, today),
          is_active: !rule.isActive,
        }),
      ),
    );
  }

  function remove(rule: ExpenseRule) {
    if (
      !window.confirm(
        `ลบรายจ่ายประจำ "${rule.name}" ใช่หรือไม่? รายการที่บันทึกไปแล้วจะยังอยู่`,
      )
    )
      return;

    void run(() => deleteRecord(PATH, rule.id));
  }

  const canCreate = reference.accounts.length > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">รายจ่ายประจำ</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ค่าผ่อนบ้าน ประกัน ค่าน้ำ ค่าไฟ และอื่น ๆ เมื่อจ่ายจริงให้กด
            “บันทึกว่าจ่ายแล้ว” ใส่ยอดจริงได้ (ทำได้แม้ออฟไลน์)
          </p>
        </div>
        {editing === null && canCreate ? (
          <Button
            className="gap-2"
            onClick={() => setEditing("new")}
            disabled={!online}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มรายจ่ายประจำ
          </Button>
        ) : null}
      </header>

      {!loaded ? <p>กำลังโหลดข้อมูล...</p> : null}
      {loaded && !canCreate ? <AccountQuickCreate /> : null}
      {!online ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          ออฟไลน์อยู่ การเพิ่ม แก้ไข ลบ และปรับรอบต้องเชื่อมต่ออินเทอร์เน็ต
          ส่วนการบันทึกว่าจ่ายแล้วทำได้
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

      {editing !== null && canCreate ? (
        <ExpenseRuleForm
          key={editing === "new" ? "new" : editing.id}
          accounts={reference.accounts}
          categories={reference.categories}
          cards={reference.cards}
          initial={editing === "new" ? null : editing}
          today={today}
          busy={busy}
          onSubmit={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {loaded && canCreate && rules.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ยังไม่มีรายจ่ายประจำ
        </p>
      ) : null}

      {loaded
        ? rules.map((rule) => (
            <RuleCard
              key={rule.id}
              title={rule.name}
              lines={[
                `${describeSchedule(toSchedule(rule))} · ${PAYMENT_METHODS.find((m) => m.value === rule.paymentMethod)?.label ?? rule.paymentMethod}${rule.categoryId && categoryName.get(rule.categoryId) ? ` · ${categoryName.get(rule.categoryId)}` : ""}`,
                `เริ่ม ${formatDate(rule.startDate)}${rule.endDate ? ` ถึง ${formatDate(rule.endDate)}` : ""}${rule.isVariable ? " · ยอดเปลี่ยนทุกเดือน (ยอดประมาณการ)" : ""}`,
              ]}
              amount={rule.amount}
              isActive={rule.isActive}
              online={online}
              busy={busy}
              onEdit={() => setEditing(rule)}
              onToggle={() => toggle(rule)}
              onDelete={() => remove(rule)}
            >
              {rule.isActive ? (
                <OccurrenceList
                  kind="expense"
                  items={buildOccurrenceItems(
                    toSchedule(rule),
                    settled.get(rule.id) ?? new Set(),
                    overrides.get(rule.id) ?? new Map(),
                    today,
                  )}
                  defaultAmount={rule.amount}
                  online={online}
                  today={today}
                  onRecord={(date, amount, txnDate) =>
                    record(rule, date, amount, txnDate)
                  }
                  onOverride={(date, amount, skipped) =>
                    override(rule, date, amount, skipped)
                  }
                  onClearOverride={clearOverride}
                />
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  ปิดใช้งานอยู่ ไม่แสดงรอบและไม่รวมในการพยากรณ์
                </p>
              )}
            </RuleCard>
          ))
        : null}

      {loaded && canCreate ? (
        <PlannedSection
          kind="expense"
          accounts={reference.accounts}
          categories={reference.categories}
        />
      ) : null}
      {loaded ? <BudgetsSection categories={reference.categories} /> : null}
    </div>
  );
}
