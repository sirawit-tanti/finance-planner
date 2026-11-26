import { useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Select";
import { toFormErrors } from "../../lib/api/errors";
import { todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { AccountQuickCreate } from "../reference/AccountQuickCreate";
import { useReference } from "../reference/useReference";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import { createPlan, simulatePlan } from "./api";
import { InstallmentForm } from "./InstallmentForm";
import { buildPlanViews, parseItem, parsePlan } from "./planData";
import { PlanCard } from "./PlanCard";
import {
  buildInstallmentBody,
  type InstallmentFormValues,
  type Simulation,
} from "./schemas";
import { SimulationResult } from "./SimulationResult";

interface Simulated {
  body: Record<string, unknown>;
  result: Simulation;
}

export default function InstallmentsPage() {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const reference = useReference();
  const plansMirror = useMirror("installment_plans");
  const itemsMirror = useMirror("installment_schedule_items");
  const today = todayBangkok();
  const [months, setMonths] = useState("12");
  const [simulated, setSimulated] = useState<Simulated | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const views = useMemo(() => {
    const plans = plansMirror.records.flatMap((r) => {
      const p = parsePlan(r.data);

      return p ? [p] : [];
    });
    const items = itemsMirror.records.flatMap((r) => {
      const i = parseItem(r.data);

      return i ? [i] : [];
    });

    return buildPlanViews(plans, items, today);
  }, [plansMirror.records, itemsMirror.records, today]);

  const accountName = useMemo(
    () => new Map(reference.accounts.map((a) => [a.id, a.name])),
    [reference.accounts],
  );
  const cardName = useMemo(
    () => new Map(reference.cards.map((c) => [c.id, c.name])),
    [reference.cards],
  );
  const loaded = reference.loaded && plansMirror.loaded && itemsMirror.loaded;

  function errorText(e: unknown): string {
    const { fields, message: m } = toFormErrors(e);

    return m ?? Object.values(fields).join(" / ");
  }

  async function simulate(values: InstallmentFormValues) {
    setMessage(null);
    setError(null);
    const body = buildInstallmentBody(values);
    try {
      setSimulated({ body, result: await simulatePlan(body, Number(months)) });
    } catch (e) {
      setSimulated(null);
      throw new Error(errorText(e));
    }
  }

  async function save() {
    if (simulated === null) return;

    setSaving(true);
    setError(null);
    try {
      await createPlan(simulated.body);
      await engine?.syncNow();
      setSimulated(null);
      setMessage("บันทึกแผนผ่อนชำระแล้ว");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  const blocked = online
    ? null
    : "ออฟไลน์อยู่ การคำนวณและสร้างแผนต้องเชื่อมต่ออินเทอร์เน็ต";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">ผ่อนชำระ</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ทดลองคำนวณก่อนบันทึกจริง
          ตารางงวดสร้างครั้งเดียวตอนบันทึกและตรงกับสัญญา
          ดูแผนที่มีอยู่ได้แม้ออฟไลน์
        </p>
      </header>

      {!loaded ? <p>กำลังโหลดข้อมูล...</p> : null}

      {loaded ? (
        <section aria-label="แผนผ่อนที่มีอยู่" className="space-y-4">
          <h2 className="text-lg font-semibold">แผนผ่อนที่มีอยู่</h2>
          {views.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              ยังไม่มีแผนผ่อน
            </p>
          ) : null}
          {views.map((view) => (
            <PlanCard
              key={view.id}
              view={view}
              fundingName={
                (view.cardId
                  ? cardName.get(view.cardId)
                  : view.accountId
                    ? accountName.get(view.accountId)
                    : null) ?? null
              }
              online={online}
              today={today}
              onChanged={async () => {
                await engine?.syncNow();
              }}
            />
          ))}
        </section>
      ) : null}

      {loaded &&
      reference.accounts.length === 0 &&
      reference.cards.length === 0 ? (
        <AccountQuickCreate />
      ) : null}

      {loaded &&
      (reference.accounts.length > 0 || reference.cards.length > 0) ? (
        <Card title="ทดลองคำนวณ / เพิ่มแผนผ่อนใหม่">
          <div className="space-y-4">
            <Select
              label="ดูผลต่อเงินคงเหลือล่วงหน้า"
              value={months}
              onChange={(e) => {
                setMonths(e.target.value);
                setSimulated(null);
              }}
            >
              <option value="6">6 เดือน</option>
              <option value="12">12 เดือน</option>
              <option value="24">24 เดือน</option>
            </Select>
            <InstallmentForm
              accounts={reference.accounts}
              categories={reference.categories}
              cards={reference.cards}
              today={today}
              submitLabel="คำนวณผลกระทบ"
              blockedReason={blocked}
              onSubmit={simulate}
              onChange={() => setSimulated(null)}
            />
          </div>
        </Card>
      ) : null}

      {simulated !== null ? (
        <>
          <SimulationResult
            result={simulated.result}
            isCard={simulated.body.funding_type === "credit_card"}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => void save()}
              loading={saving}
              disabled={!online}
            >
              บันทึกเป็นแผนผ่อนจริง
            </Button>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              ยังไม่ได้บันทึก ผลข้างต้นเป็นเพียงการจำลอง
              ถ้าแก้ฟอร์มต้องคำนวณใหม่
            </p>
          </div>
        </>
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
  );
}
