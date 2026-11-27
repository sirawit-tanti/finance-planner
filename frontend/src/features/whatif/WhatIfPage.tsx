import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Money } from "../../components/ui/Money";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { toFormErrors } from "../../lib/api/errors";
import { formatMonth, todayBangkok } from "../../lib/format/date";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { ImpactSummary } from "../installments/ImpactSummary";
import { InstallmentForm } from "../installments/InstallmentForm";
import { buildInstallmentBody } from "../installments/schemas";
import { str } from "../reference/refs";
import { useReference } from "../reference/useReference";
import { useMirror } from "../sync/useMirror";
import {
  deleteScenario,
  fetchScenarios,
  runWhatIf,
  saveScenario,
  type Scenario,
  type WhatIfResult,
} from "./api";
import {
  changeErrorLines,
  CHANGE_OPTIONS,
  describeChange,
  type ChangeBody,
  type ChangeType,
  type SimpleChangeType,
} from "./changes";
import { ChangeForm, type SourceOption } from "./ChangeForm";
import { LazyComparisonChart } from "./LazyComparisonChart";

function useSources(): {
  sources: SourceOption[];
  payoffPlans: SourceOption[];
} {
  const incomes = useMirror("income_sources");
  const expenses = useMirror("recurring_expenses");
  const plans = useMirror("installment_plans");
  const goals = useMirror("savings_goals");
  const planned = useMirror("planned_items");

  return useMemo(() => {
    const pick = (
      type: string,
      records: { id: string; data: Record<string, unknown> }[],
      keep: (d: Record<string, unknown>) => boolean = () => true,
    ): SourceOption[] =>
      records.flatMap((r) => {
        const name = str(r.data, "name");

        return name !== null && keep(r.data) ? [{ type, id: r.id, name }] : [];
      });
    const activePlans = plans.records.filter((r) => r.data.status === "active");

    return {
      sources: [
        ...pick("income_source", incomes.records, (d) => d.is_active !== false),
        ...pick(
          "recurring_expense",
          expenses.records,
          (d) => d.is_active !== false,
        ),
        ...pick("installment_plan", activePlans),
        ...pick("savings_goal", goals.records, (d) => d.is_active !== false),
        ...pick("planned_item", planned.records, (d) => d.status === "planned"),
      ],
      payoffPlans: pick(
        "installment_plan",
        activePlans.filter((r) => r.data.funding_type === "account"),
      ),
    };
  }, [
    incomes.records,
    expenses.records,
    plans.records,
    goals.records,
    planned.records,
  ]);
}

export default function WhatIfPage() {
  const online = useOnlineStatus();
  const reference = useReference();
  const { sources, payoffPlans } = useSources();
  const today = todayBangkok();
  const [type, setType] = useState<ChangeType>("add_one_off");
  const [drafts, setDrafts] = useState<ChangeBody[]>([]);
  const [months, setMonths] = useState("12");
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [running, setRunning] = useState(false);
  const [errorLines, setErrorLines] = useState<string[]>([]);
  const [scenarioName, setScenarioName] = useState("");
  const [scenarios, setScenarios] = useState<Scenario[] | null>(null);
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [reloadScenarios, setReloadScenarios] = useState(0);

  const lookup = useCallback(
    (sourceType: string, id: string): string | null =>
      sources.find((s) => s.type === sourceType && s.id === id)?.name ?? null,
    [sources],
  );

  useEffect(() => {
    if (!online) return;

    const controller = new AbortController();
    fetchScenarios(controller.signal)
      .then((list) => setScenarios(list))
      .catch(() => {
        if (!controller.signal.aborted) setScenarios(null);
      });

    return () => controller.abort();
  }, [online, reloadScenarios]);

  function add(body: ChangeBody) {
    setDrafts((d) => [...d, body]);
    setResult(null);
    setErrorLines([]);
  }

  function removeAt(index: number) {
    setDrafts((d) => d.filter((_, i) => i !== index));
    setResult(null);
    setErrorLines([]);
  }

  async function run() {
    setRunning(true);
    setErrorLines([]);
    try {
      setResult(await runWhatIf(drafts, Number(months)));
    } catch (e) {
      const { fields, message } = toFormErrors(e);
      setResult(null);
      setErrorLines(message !== null ? [message] : changeErrorLines(fields));
    } finally {
      setRunning(false);
    }
  }

  async function save() {
    setScenarioError(null);
    if (scenarioName.trim() === "") {
      setScenarioError("กรุณาตั้งชื่อสถานการณ์");

      return;
    }
    try {
      await saveScenario(scenarioName.trim(), drafts);
      setScenarioName("");
      setReloadScenarios((n) => n + 1);
    } catch (e) {
      const { fields, message } = toFormErrors(e);
      setScenarioError(message ?? Object.values(fields).join(" / "));
    }
  }

  async function removeScenario(id: string) {
    if (!window.confirm("ลบสถานการณ์นี้ใช่หรือไม่?")) return;

    try {
      await deleteScenario(id);
      setReloadScenarios((n) => n + 1);
    } catch (e) {
      setScenarioError(toFormErrors(e).message ?? "ลบไม่สำเร็จ");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">จำลองสถานการณ์</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ลองเปลี่ยนรายรับ รายจ่าย หนี้ หรือเงินออม แล้วดูผลก่อน/หลัง
          โดยไม่แก้ข้อมูลจริง
        </p>
      </header>

      <Card title="การเปลี่ยนแปลงที่ต้องการจำลอง">
        <div className="space-y-4">
          <Select
            label="ชนิดการเปลี่ยนแปลง"
            value={type}
            onChange={(e) => setType(e.target.value as ChangeType)}
          >
            {CHANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>

          {type === "add_installment" ? (
            <InstallmentForm
              accounts={reference.accounts}
              categories={reference.categories}
              cards={reference.cards}
              today={today}
              submitLabel="เพิ่มเข้าการจำลอง"
              onSubmit={async (values) =>
                add({
                  type: "add_installment",
                  ...buildInstallmentBody(values),
                })
              }
            />
          ) : (
            <ChangeForm
              key={type}
              type={type as SimpleChangeType}
              sources={sources}
              payoffPlans={payoffPlans}
              onAdd={add}
            />
          )}
        </div>
      </Card>

      <Card title="รายการที่จะจำลอง">
        {drafts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ยังไม่มีการเปลี่ยนแปลง เพิ่มจากฟอร์มด้านบน (ได้สูงสุด 20 รายการ)
          </p>
        ) : (
          <ol
            aria-label="รายการที่จะจำลอง"
            className="list-decimal space-y-2 pl-5 text-sm"
          >
            {drafts.map((d, index) => (
              <li key={index}>
                <span className="flex items-start justify-between gap-2">
                  <span>{describeChange(d, lookup)}</span>
                  <button
                    type="button"
                    aria-label={`ลบการเปลี่ยนแปลงที่ ${index + 1}`}
                    onClick={() => removeAt(index)}
                    className="shrink-0 rounded-lg p-1.5 text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Select
            label="ดูผลล่วงหน้า"
            value={months}
            onChange={(e) => {
              setMonths(e.target.value);
              setResult(null);
            }}
          >
            <option value="6">6 เดือน</option>
            <option value="12">12 เดือน</option>
            <option value="24">24 เดือน</option>
          </Select>
          <Button
            onClick={() => void run()}
            loading={running}
            disabled={drafts.length === 0 || !online}
          >
            รันการจำลอง
          </Button>
          {drafts.length > 0 ? (
            <Button
              variant="ghost"
              onClick={() => {
                setDrafts([]);
                setResult(null);
                setErrorLines([]);
              }}
            >
              ล้างทั้งหมด
            </Button>
          ) : null}
        </div>
        {!online ? (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ การจำลองต้องเชื่อมต่ออินเทอร์เน็ต (Server เป็นผู้คำนวณ)
          </p>
        ) : null}
      </Card>

      {errorLines.length > 0 ? (
        <ul
          role="alert"
          className="list-disc space-y-1 rounded-lg bg-red-50 p-3 pl-8 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {errorLines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      ) : null}

      {result !== null ? (
        <section aria-label="ผลการจำลอง" className="space-y-4">
          <Card title="ก่อนและหลังการเปลี่ยนแปลง">
            <div className="mb-4 grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["ก่อน", result.before],
                  ["หลัง", result.after],
                ] as const
              ).map(([label, s]) => (
                <div
                  key={label}
                  className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800"
                >
                  <p className="mb-1 font-medium">{label}</p>
                  <p>
                    เงินคงเหลือสิ้นช่วง{" "}
                    <Money
                      value={s.final_closing}
                      signed
                      className="font-semibold"
                    />
                  </p>
                  <p>
                    ยอดต่ำสุด{" "}
                    <Money
                      value={s.lowest_balance}
                      signed
                      className="font-semibold"
                    />
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    เดือนเสี่ยง:{" "}
                    {s.risk_months.length === 0
                      ? "ไม่มี"
                      : s.risk_months.map((k) => formatMonth(k)).join(", ")}
                  </p>
                </div>
              ))}
            </div>
            <ImpactSummary impact={result.comparison} />
          </Card>
          <Card title="กราฟเงินคงเหลือปลายเดือน">
            <LazyComparisonChart comparison={result.comparison} />
          </Card>
        </section>
      ) : null}

      <Card title="สถานการณ์ที่บันทึกไว้">
        <div className="flex flex-wrap items-end gap-3">
          <TextField
            label="ชื่อสถานการณ์"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
          />
          <Button
            variant="secondary"
            onClick={() => void save()}
            disabled={drafts.length === 0 || !online}
          >
            บันทึกสถานการณ์นี้
          </Button>
        </div>
        {scenarioError ? (
          <p
            role="alert"
            className="mt-2 text-sm text-red-600 dark:text-red-400"
          >
            {scenarioError}
          </p>
        ) : null}
        {scenarios === null ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            {online
              ? "โหลดรายการไม่ได้"
              : "ออฟไลน์อยู่ ดูสถานการณ์ที่บันทึกไว้ไม่ได้"}
          </p>
        ) : scenarios.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            ยังไม่มีสถานการณ์ที่บันทึกไว้
          </p>
        ) : (
          <ul
            aria-label="สถานการณ์ที่บันทึกไว้"
            className="mt-3 divide-y divide-slate-100 dark:divide-slate-800"
          >
            {scenarios.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2 py-2 text-sm"
              >
                <span>
                  {s.name}{" "}
                  <span className="text-xs text-slate-500">
                    ({s.changes.length} การเปลี่ยนแปลง)
                  </span>
                </span>
                <span className="flex gap-1">
                  <Button
                    variant="secondary"
                    className="px-2 py-1"
                    onClick={() => {
                      setDrafts(s.changes as ChangeBody[]);
                      setResult(null);
                      setErrorLines([]);
                    }}
                  >
                    โหลด
                  </Button>
                  <button
                    type="button"
                    aria-label={`ลบสถานการณ์ ${s.name}`}
                    onClick={() => void removeScenario(s.id)}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
