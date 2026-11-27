import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { createRecord, deleteRecord, updateRecord } from "../../lib/api/crud";
import { formatDate, todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { newId } from "../../lib/sync/id";
import { PlannedSection } from "../planned/PlannedSection";
import { AccountQuickCreate } from "../reference/AccountQuickCreate";
import { useReference } from "../reference/useReference";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import { useRestAction } from "../sync/useRestAction";
import { incomeBody, incomeInitial, type IncomeFormValues } from "./forms";
import { IncomeRuleForm } from "./IncomeRuleForm";
import { buildOccurrenceItems, describeSchedule } from "./occurrences";
import { OccurrenceList } from "./OccurrenceList";
import {
  overridesByRule,
  parseIncomeRule,
  settledByRule,
  toSchedule,
  type IncomeRule,
} from "./rows";
import { RuleCard } from "./RuleCard";
import { incomeSettlementPayload } from "./settlement";

const PATH = "/api/income-sources";
const NO_ENGINE =
  "ยังเปิดที่เก็บข้อมูลในเครื่องไม่เสร็จ กรุณารอสักครู่แล้วลองใหม่";

export default function IncomePage() {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const reference = useReference();
  const rulesMirror = useMirror("income_sources");
  const txMirror = useMirror("transactions");
  const overridesMirror = useMirror("recurring_overrides");
  const { busy, error, run } = useRestAction();
  const today = todayBangkok();
  const [editing, setEditing] = useState<"new" | IncomeRule | null>(null);

  const rules = useMemo(
    () =>
      rulesMirror.records
        .flatMap((r) => {
          const rule = parseIncomeRule(r);

          return rule ? [rule] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name, "th")),
    [rulesMirror.records],
  );
  const settled = useMemo(
    () => settledByRule(txMirror.records, "income_source_id"),
    [txMirror.records],
  );
  const overrides = useMemo(
    () => overridesByRule(overridesMirror.records, "income"),
    [overridesMirror.records],
  );
  const accountName = useMemo(
    () => new Map(reference.accounts.map((a) => [a.id, a.name])),
    [reference.accounts],
  );
  const loaded =
    rulesMirror.loaded &&
    txMirror.loaded &&
    overridesMirror.loaded &&
    reference.loaded;

  async function save(values: IncomeFormValues) {
    const target = editing !== null && editing !== "new" ? editing : null;
    const body = incomeBody(values);
    const ok = await run(() =>
      target ? updateRecord(PATH, target.id, body) : createRecord(PATH, body),
    );
    if (ok) setEditing(null);
  }

  async function record(
    rule: IncomeRule,
    date: string,
    amount: string,
    txnDate: string,
  ) {
    if (engine === null) throw new Error(NO_ENGINE);

    await engine.enqueue({
      entity: "transactions",
      action: "create",
      entityId: newId(),
      payload: incomeSettlementPayload(rule, date, txnDate, amount),
    });
  }

  async function override(
    rule: IncomeRule,
    date: string,
    amount: string | null,
    skipped: boolean,
  ) {
    await run(() =>
      createRecord("/api/recurring-overrides", {
        source_type: "income",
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

  function toggle(rule: IncomeRule) {
    void run(() =>
      updateRecord(
        PATH,
        rule.id,
        incomeBody({
          ...incomeInitial(rule, "", today),
          is_active: !rule.isActive,
        }),
      ),
    );
  }

  function remove(rule: IncomeRule) {
    if (
      !window.confirm(
        `ลบรายรับประจำ "${rule.name}" ใช่หรือไม่? รายการที่บันทึกไปแล้วจะยังอยู่`,
      )
    )
      return;

    void run(() => deleteRecord(PATH, rule.id));
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">รายรับ</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            รายรับประจำเข้าการพยากรณ์อัตโนมัติ เมื่อได้รับเงินจริงให้กด
            “บันทึกว่ารับแล้ว” (ทำได้แม้ออฟไลน์)
          </p>
        </div>
        {editing === null && reference.accounts.length > 0 ? (
          <Button
            className="gap-2"
            onClick={() => setEditing("new")}
            disabled={!online}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มรายรับประจำ
          </Button>
        ) : null}
      </header>

      {!loaded ? <p>กำลังโหลดข้อมูล...</p> : null}
      {loaded && reference.accounts.length === 0 ? (
        <AccountQuickCreate />
      ) : null}
      {!online ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          ออฟไลน์อยู่ การเพิ่ม แก้ไข ลบ และปรับรอบต้องเชื่อมต่ออินเทอร์เน็ต
          ส่วนการบันทึกว่ารับแล้วทำได้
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

      {editing !== null && reference.accounts.length > 0 ? (
        <IncomeRuleForm
          key={editing === "new" ? "new" : editing.id}
          accounts={reference.accounts}
          initial={editing === "new" ? null : editing}
          today={today}
          busy={busy}
          onSubmit={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {loaded && reference.accounts.length > 0 && rules.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ยังไม่มีรายรับประจำ
        </p>
      ) : null}

      {loaded
        ? rules.map((rule) => (
            <RuleCard
              key={rule.id}
              title={rule.name}
              lines={[
                describeSchedule(toSchedule(rule)),
                `เริ่ม ${formatDate(rule.startDate)}${rule.endDate ? ` ถึง ${formatDate(rule.endDate)}` : ""}${rule.accountId && accountName.get(rule.accountId) ? ` · เข้า ${accountName.get(rule.accountId)}` : ""}`,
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
                  kind="income"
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

      {loaded && reference.accounts.length > 0 ? (
        <PlannedSection
          kind="income"
          accounts={reference.accounts}
          categories={reference.categories}
        />
      ) : null}
    </div>
  );
}
