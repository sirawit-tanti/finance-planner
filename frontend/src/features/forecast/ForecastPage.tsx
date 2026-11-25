import { RefreshCw } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { StaleNotice } from "../../components/ui/StaleNotice";
import { TextField } from "../../components/ui/TextField";
import { formatDate, formatMonth, todayBangkok } from "../../lib/format/date";
import { formatDateTime } from "../../lib/format/datetime";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { useSync } from "../sync/syncContext";
import { useSnapshotQuery } from "../sync/useSnapshotQuery";
import { fetchForecast } from "./api";
import { ForecastTable } from "./ForecastTable";
import {
  resolveView,
  validateCustom,
  visibleMonths,
  VIEW_OPTIONS,
  type CustomRange,
  type ViewId,
} from "./forecastViews";
import { LazyCharts } from "./LazyCharts";
import { forecastSchema, type Forecast } from "./schemas";

const dataVersion = (data: Forecast): number => data.data_version;

function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-xl font-semibold">{children}</p>
    </section>
  );
}

export default function ForecastPage() {
  const online = useOnlineStatus();
  const { state: sync } = useSync();
  const [viewId, setViewId] = useState<ViewId>("12");
  const [draft, setDraft] = useState({ from: todayBangkok(), months: "12" });
  const [custom, setCustom] = useState<CustomRange | null>(null);
  const [customErrors, setCustomErrors] = useState<{
    from?: string;
    months?: string;
  }>({});
  const refreshRef = useRef(false);

  const resolved = useMemo(() => resolveView(viewId, custom), [viewId, custom]);
  const key = `forecast:${resolved.from ?? "today"}:${resolved.months}`;

  const fetcher = useCallback(
    (signal: AbortSignal) => {
      const refresh = refreshRef.current;
      refreshRef.current = false;

      return fetchForecast(
        { months: resolved.months, from: resolved.from, refresh },
        signal,
      );
    },
    [resolved],
  );
  const { view, reload } = useSnapshotQuery({
    key,
    fetcher,
    schema: forecastSchema,
    dataVersion,
  });

  function applyCustom(event?: FormEvent) {
    event?.preventDefault();
    const result = validateCustom(draft.from, draft.months);
    if (!result.ok) {
      setCustomErrors(result.errors);

      return;
    }
    setCustomErrors({});
    setCustom(result.value);
  }

  function selectView(id: ViewId) {
    setViewId(id);
    if (id === "custom") applyCustom(); // the pre-filled range (today, 12 months) is valid
  }

  function recalculate() {
    refreshRef.current = true;
    reload();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">พยากรณ์เงินสด</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            เงินคงเหลือล่วงหน้าตามวันที่เงินเข้า-ออกจริง คำนวณโดย Server
          </p>
        </div>
        <Button
          variant="secondary"
          className="gap-2"
          onClick={recalculate}
          disabled={!online || view.status === "loading"}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          คำนวณใหม่
        </Button>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="ช่วงเวลา">
        {VIEW_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={viewId === option.id}
            onClick={() => selectView(option.id)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-teal-600 ${
              viewId === option.id
                ? "border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950"
                : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {viewId === "custom" ? (
        <form
          onSubmit={applyCustom}
          noValidate
          className="grid max-w-xl gap-3 sm:grid-cols-3 sm:items-start"
        >
          <TextField
            label="เริ่มจากวันที่"
            type="date"
            value={draft.from}
            onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
            error={customErrors.from}
          />
          <TextField
            label="จำนวนเดือน (1–36)"
            type="number"
            min={1}
            max={36}
            inputMode="numeric"
            value={draft.months}
            onChange={(e) =>
              setDraft((d) => ({ ...d, months: e.target.value }))
            }
            error={customErrors.months}
          />
          <Button type="submit" className="sm:mt-6">
            แสดงผล
          </Button>
        </form>
      ) : null}

      {view.status === "loading" ? <p>กำลังโหลดข้อมูล...</p> : null}

      {view.status === "error" ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          <p>{view.message}</p>
          <Button variant="secondary" onClick={reload}>
            ลองใหม่
          </Button>
        </div>
      ) : null}

      {view.status === "ready" ? (
        <ForecastBody
          data={view.data}
          savedAt={view.savedAt}
          pending={sync.pending}
          pick={resolved.pick}
        />
      ) : null}
    </div>
  );
}

function ForecastBody({
  data,
  savedAt,
  pending,
  pick,
}: {
  data: Forecast;
  savedAt: string | null;
  pending: number;
  pick: "all" | "next";
}) {
  const months = visibleMonths(data.months, pick);

  return (
    <>
      <StaleNotice savedAt={savedAt} pending={pending} />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        คำนวณจากวันที่ {formatDate(data.from)} ถึง {formatDate(data.to)} ·
        คำนวณเมื่อ {formatDateTime(data.generated_at)}
      </p>

      {pick === "all" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="เงินคงเหลือสิ้นสุดช่วง">
              <Money value={data.summary.final_closing} signed />
            </Stat>
            <Stat label="ยอดต่ำสุดตลอดช่วง">
              <Money value={data.summary.lowest_balance} signed />
            </Stat>
            <Stat label="ยอดผ่อนรวม">
              <Money value={data.summary.total_installments} />
            </Stat>
            <Stat label="ดอกเบี้ยผ่อนรวม">
              <Money value={data.summary.total_interest} />
            </Stat>
            <Stat label="เงินออมที่แนะนำต่อเดือน">
              <Money value={data.summary.recommended_monthly_saving} />
            </Stat>
          </div>
          {data.summary.risk_months.length > 0 ? (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              เดือนที่เสี่ยงเงินไม่พอ:{" "}
              {data.summary.risk_months.map((k) => formatMonth(k)).join(", ")}
            </p>
          ) : null}
        </>
      ) : null}

      <LazyCharts
        months={months}
        emergencyFund={data.emergency_fund}
        charts={
          pick === "all"
            ? ["balance", "flow", "installments"]
            : ["balance", "flow"]
        }
      />

      {months.length > 0 ? (
        <ForecastTable months={months} />
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ไม่มีข้อมูลในช่วงนี้
        </p>
      )}

      <details className="text-xs text-slate-500 dark:text-slate-400">
        <summary className="cursor-pointer">สมมติฐานของการพยากรณ์</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>บิลบัตรเครดิตที่ยังไม่ออกถือว่าจ่ายเต็มจำนวนในวันครบกำหนด</li>
          <li>
            ค่าใช้จ่ายทั่วไปใช้งบรายเดือน (ถ้าไม่มีงบใช้ค่าเฉลี่ย 3 เดือนก่อน)
            กระจายรายวัน
          </li>
          <li>เงินออมเป็นการกันเงิน ไม่ลดเงินสด แต่ลด "เงินที่ใช้ได้จริง"</li>
          <li>วันเดียวกัน นับเงินเข้าก่อนเงินออกเมื่อหายอดต่ำสุด</li>
          <li>รายการก่อนวันเริ่มต้นอยู่ในเงินคงเหลือแล้ว ไม่นับซ้ำ</li>
        </ul>
      </details>
    </>
  );
}
