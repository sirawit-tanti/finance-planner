import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { createRecord, deleteRecord, updateRecord } from "../../lib/api/crud";
import { formatDate, todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { newId } from "../../lib/sync/id";
import { fieldErrors } from "../auth/authSchemas";
import { fetchDashboard } from "../dashboard/api";
import { dashboardSchema } from "../dashboard/schemas";
import { useSync } from "../sync/syncContext";
import { useMirror } from "../sync/useMirror";
import { useRestAction } from "../sync/useRestAction";
import { useSnapshotQuery } from "../sync/useSnapshotQuery";
import {
  contributionPayload,
  contributionSchema,
  goalBody,
  goalFormSchema,
  goalInitial,
  type ContributionValues,
  type GoalFormValues,
} from "./forms";
import {
  buildGoalViews,
  parseContribution,
  parseGoal,
  type GoalRow,
  type GoalView,
} from "./savingsData";

const PATH = "/api/savings-goals";

function GoalForm({
  initial,
  today,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: GoalRow | null;
  today: string;
  busy: boolean;
  onSubmit: (v: GoalFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<GoalFormValues>(() =>
    goalInitial(initial, today),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set =
    (key: keyof GoalFormValues) => (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = goalFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }
    setErrors({});
    await onSubmit(parsed.data);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={initial ? "แก้ไขเป้าหมายออม" : "เพิ่มเป้าหมายออม"}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold">
        {initial ? "แก้ไขเป้าหมายออม" : "เพิ่มเป้าหมายออม"}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="ชื่อเป้าหมาย"
          value={values.name}
          onChange={set("name")}
          error={errors.name}
        />
        <TextField
          label="เป้าหมาย (บาท)"
          inputMode="decimal"
          value={values.target_amount}
          onChange={set("target_amount")}
          error={errors.target_amount}
        />
        <TextField
          label="ออมเดือนละ (บาท)"
          inputMode="decimal"
          value={values.monthly_amount}
          onChange={set("monthly_amount")}
          error={errors.monthly_amount}
          hint="ถูกกันออกจากเงินที่ใช้จ่ายได้ในการพยากรณ์ แต่ไม่ลดเงินสด"
        />
        <TextField
          label="วันที่เริ่มออม"
          type="date"
          value={values.start_date}
          onChange={set("start_date")}
          error={errors.start_date}
        />
        <TextField
          label="วันที่อยากสำเร็จ (ไม่บังคับ)"
          type="date"
          value={values.target_date}
          onChange={set("target_date")}
          error={errors.target_date}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={busy}>
          บันทึก
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}

function ContributionForm({
  today,
  onSubmit,
  onCancel,
}: {
  today: string;
  onSubmit: (v: ContributionValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<ContributionValues>({
    amount: "",
    contribution_date: today,
    status: "actual",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = contributionSchema(today).safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }
    setErrors({});
    setSubmitting(true);
    setFormError(null);
    try {
      await onSubmit(parsed.data);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="เติมเงินออม"
      className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="จำนวนเงินที่ออม (บาท)"
          inputMode="decimal"
          value={values.amount}
          onChange={(e) => setValues((v) => ({ ...v, amount: e.target.value }))}
          error={errors.amount}
        />
        <TextField
          label="วันที่"
          type="date"
          value={values.contribution_date}
          onChange={(e) =>
            setValues((v) => ({ ...v, contribution_date: e.target.value }))
          }
          error={errors.contribution_date}
        />
        <Select
          label="สถานะ"
          value={values.status}
          onChange={(e) => setValues((v) => ({ ...v, status: e.target.value }))}
        >
          <option value="actual">ออมแล้ว</option>
          <option value="planned">วางแผนไว้ (ยังไม่นับเป็นยอดสะสม)</option>
        </Select>
      </div>
      {formError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {formError}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" loading={submitting}>
          บันทึกเงินออม
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          ยกเลิก
        </Button>
      </div>
    </form>
  );
}

export default function SavingsPage() {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const goalsMirror = useMirror("savings_goals");
  const contributionsMirror = useMirror("savings_contributions");
  const { busy, error, run } = useRestAction();
  const today = todayBangkok();
  const [editing, setEditing] = useState<"new" | GoalRow | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const { view: dashboard } = useSnapshotQuery({
    key: "dashboard",
    fetcher: fetchDashboard,
    schema: dashboardSchema,
  });

  const goals = useMemo(() => {
    const rows = goalsMirror.records.flatMap((r) => {
      const g = parseGoal(r);

      return g ? [g] : [];
    });
    const contributions = contributionsMirror.records.flatMap((r) => {
      const c = parseContribution(r);

      return c ? [c] : [];
    });

    return buildGoalViews(rows, contributions, today);
  }, [goalsMirror.records, contributionsMirror.records, today]);

  const loaded = goalsMirror.loaded && contributionsMirror.loaded;

  async function saveGoal(values: GoalFormValues) {
    const target = editing !== null && editing !== "new" ? editing : null;
    const body = goalBody(values);
    const ok = await run(() =>
      target ? updateRecord(PATH, target.id, body) : createRecord(PATH, body),
    );
    if (ok) setEditing(null);
  }

  function removeGoal(goal: GoalView) {
    if (!window.confirm(`ลบเป้าหมาย "${goal.name}" ใช่หรือไม่?`)) return;

    void run(() => deleteRecord(PATH, goal.id));
  }

  async function contribute(goalId: string, values: ContributionValues) {
    if (engine === null)
      throw new Error(
        "ยังเปิดที่เก็บข้อมูลในเครื่องไม่เสร็จ กรุณารอสักครู่แล้วลองใหม่",
      );

    await engine.enqueue({
      entity: "savings_contributions",
      action: "create",
      entityId: newId(),
      payload: contributionPayload(goalId, values),
    });
    setAdding(null);
  }

  async function removeContribution(id: string) {
    if (engine === null || !window.confirm("ลบรายการออมนี้ใช่หรือไม่?")) return;

    setLocalError(null);
    try {
      await engine.enqueue({
        entity: "savings_contributions",
        action: "delete",
        entityId: id,
      });
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">เป้าหมายออม</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            เติมเงินออมได้แม้ออฟไลน์ เงินออมเป็นการกันเงิน
            แยกออกจากเงินที่ใช้จ่ายได้
          </p>
        </div>
        {editing === null ? (
          <Button
            className="gap-2"
            onClick={() => setEditing("new")}
            disabled={!online}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มเป้าหมาย
          </Button>
        ) : null}
      </header>

      {dashboard.status === "ready" ? (
        <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800 dark:bg-teal-950 dark:text-teal-200">
          เงินออมที่แนะนำต่อเดือน{" "}
          <Money
            value={dashboard.data.savings.recommended_monthly}
            className="font-semibold"
          />{" "}
          (คิดจากส่วนเกินต่ำสุดของเดือนที่ครบ ตามภาระหนี้จริงในการพยากรณ์)
        </p>
      ) : null}

      {!loaded ? <p>กำลังโหลดข้อมูล...</p> : null}
      {!online ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          ออฟไลน์อยู่ การเพิ่ม แก้ไข และลบเป้าหมายต้องเชื่อมต่ออินเทอร์เน็ต
          ส่วนการเติมเงินออมทำได้
        </p>
      ) : null}
      {(error ?? localError) ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error ?? localError}
        </p>
      ) : null}

      {editing !== null ? (
        <GoalForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          today={today}
          busy={busy}
          onSubmit={saveGoal}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {loaded && goals.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ยังไม่มีเป้าหมายออม
        </p>
      ) : null}

      {loaded
        ? goals.map((goal) => (
            <section
              key={goal.id}
              aria-label={goal.name}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">
                    {goal.name}
                    {!goal.isActive ? (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal dark:bg-slate-800">
                        ปิดอยู่
                      </span>
                    ) : null}
                  </h2>
                  <p className="text-sm">
                    ออมแล้ว{" "}
                    <Money value={goal.saved} className="font-semibold" /> จาก{" "}
                    <Money value={goal.target} />
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={`แก้ไข ${goal.name}`}
                    disabled={!online || busy}
                    onClick={() => setEditing(goal)}
                    className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`ลบ ${goal.name}`}
                    disabled={!online || busy}
                    onClick={() => removeGoal(goal)}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div
                role="progressbar"
                aria-label={`ความคืบหน้า ${goal.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Number(goal.percent)}
                className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              >
                <div
                  className="h-full bg-teal-600 dark:bg-teal-400"
                  style={{ width: `${goal.percent}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ความคืบหน้า {goal.percent}% ·{" "}
                {goal.monthsToGoal === 0
                  ? "ถึงเป้าหมายแล้ว"
                  : goal.monthsToGoal === null
                    ? "ยังไม่ได้ตั้งเงินออมรายเดือน จึงประมาณวันที่สำเร็จไม่ได้"
                    : `อีกประมาณ ${goal.monthsToGoal} เดือน (ราววันที่ ${formatDate(goal.estimatedDate ?? "")}) ถ้าออมเดือนละ ${goal.monthly} บาท`}
              </p>

              {adding === goal.id ? (
                <ContributionForm
                  today={today}
                  onSubmit={(values) => contribute(goal.id, values)}
                  onCancel={() => setAdding(null)}
                />
              ) : (
                <Button
                  variant="secondary"
                  aria-label={`เติมเงินออม ${goal.name}`}
                  onClick={() => setAdding(goal.id)}
                >
                  เติมเงินออม
                </Button>
              )}

              {goal.contributions.length > 0 ? (
                <ul
                  aria-label={`ประวัติการออมของ ${goal.name}`}
                  className="divide-y divide-slate-100 text-sm dark:divide-slate-800"
                >
                  {goal.contributions.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <span>
                        {formatDate(c.date)} · <Money value={c.amount} />
                        {c.status === "planned" ? (
                          <span className="ml-2 text-xs text-slate-500">
                            วางแผนไว้
                          </span>
                        ) : null}
                        {c.dirty ? (
                          <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                            รอซิงค์
                          </span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        aria-label={`ลบการออมวันที่ ${formatDate(c.date)}`}
                        onClick={() => void removeContribution(c.id)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))
        : null}
    </div>
  );
}
