import { Download, FileSpreadsheet } from "lucide-react";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { StaleNotice } from "../../components/ui/StaleNotice";
import { TextField } from "../../components/ui/TextField";
import { errorText } from "../../lib/api/errorText";
import { formatMonth, todayBangkok } from "../../lib/format/date";
import { formatDateTime } from "../../lib/format/datetime";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { useSync } from "../sync/syncContext";
import { useSnapshotQuery } from "../sync/useSnapshotQuery";
import { exportCsv, exportExcel, fetchReport } from "./api";
import { LazyReportCharts } from "./LazyReportCharts";
import { presetRange, validateRange } from "./reportRange";
import { reportSchema, type ExportSection, type Report } from "./schemas";

const PRESETS = [3, 6, 12];

const MONEY = (key: string, label: string, signed = false): Column => ({
  key,
  label,
  kind: "money",
  signed,
});

const MONTHLY_COLUMNS: Column[] = [
  { key: "month", label: "เดือน" },
  MONEY("income", "รายรับ"),
  MONEY("spending", "รายจ่าย"),
  MONEY("net", "คงเหลือ", true),
  MONEY("installment_interest", "ดอกเบี้ยผ่อน"),
  MONEY("card_interest", "ดอกเบี้ยบัตร"),
];
const CASH_COLUMNS: Column[] = [
  { key: "month", label: "เดือน" },
  MONEY("income", "เงินเข้า"),
  MONEY("cash_expense", "รายจ่ายเงินสด"),
  MONEY("card_payments", "ชำระบัตร"),
  MONEY("installment_payments", "ชำระผ่อน"),
  MONEY("cash_out", "เงินออกรวม"),
  MONEY("cash_net", "สุทธิ", true),
];
const STATUS: Record<string, string> = {
  active: "กำลังผ่อน",
  completed: "ผ่อนครบแล้ว",
  closed_early: "ปิดบัญชีก่อนกำหนด",
};

function ExportButton({
  section,
  disabled,
  onExport,
}: {
  section: ExportSection;
  disabled: boolean;
  onExport: (section: ExportSection) => void;
}) {
  return (
    <Button
      variant="ghost"
      className="gap-1 px-2 py-1 text-xs"
      aria-label={`ส่งออก CSV ${section}`}
      disabled={disabled}
      onClick={() => onExport(section)}
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      CSV
    </Button>
  );
}

function ReportBody({
  report,
  disabled,
  onExport,
}: {
  report: Report;
  disabled: boolean;
  onExport: (section: ExportSection) => void;
}) {
  const monthlyRows = useMemo(
    () =>
      report.monthly.rows.map((r) => ({ ...r, month: formatMonth(r.month) })),
    [report],
  );
  const totals = { ...report.monthly.totals, month: "รวม" };
  const exportBtn = (section: ExportSection) => (
    <ExportButton section={section} disabled={disabled} onExport={onExport} />
  );
  const c = report.comparison;
  const d = report.debt;
  const previousLabel = `ช่วงก่อนหน้า (${formatMonth(report.range.previous_from)} – ${formatMonth(report.range.previous_to)})`;

  return (
    <div className="space-y-6">
      <Card title="เปรียบเทียบกับช่วงก่อนหน้า" action={exportBtn("comparison")}>
        <DataTable
          label="ตารางเปรียบเทียบ"
          columns={[
            { key: "item", label: "รายการ" },
            MONEY("current", "ช่วงที่เลือก"),
            MONEY("previous", previousLabel),
            MONEY("delta", "ผลต่าง", true),
          ]}
          rows={[
            {
              item: "รายรับ",
              current: c.current.income,
              previous: c.previous.income,
              delta: c.delta.income,
            },
            {
              item: "รายจ่าย",
              current: c.current.spending,
              previous: c.previous.spending,
              delta: c.delta.spending,
            },
            {
              item: "คงเหลือสุทธิ",
              current: c.current.net,
              previous: c.previous.net,
              delta: c.delta.net,
            },
          ]}
        />
      </Card>

      <Card title="รายรับและรายจ่ายรายเดือน" action={exportBtn("monthly")}>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          รายจ่ายนับตามวันที่ซื้อ (รวมราคาเต็มของสินค้าผ่อนและการซื้อด้วยบัตร)
          ดอกเบี้ยแสดงแยก ไม่รวมในรายจ่าย
        </p>
        <DataTable
          label="ตารางรายรับรายจ่ายรายเดือน"
          columns={MONTHLY_COLUMNS}
          rows={monthlyRows}
          footer={totals}
        />
      </Card>

      <Card title="กระแสเงินสดรายเดือน" action={exportBtn("cash_flow")}>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          นับเฉพาะเงินที่เข้า-ออกบัญชีจริง การซื้อด้วยบัตรนับเมื่อชำระบิล
        </p>
        <DataTable
          label="ตารางกระแสเงินสด"
          columns={CASH_COLUMNS}
          rows={monthlyRows}
          footer={totals}
        />
      </Card>

      <Card title="ค่าใช้จ่ายตามหมวดหมู่" action={exportBtn("categories")}>
        <DataTable
          label="ตารางค่าใช้จ่ายตามหมวดหมู่"
          columns={[
            { key: "name", label: "หมวดหมู่" },
            MONEY("amount", "ยอดรวม"),
            { key: "percent", label: "สัดส่วน", kind: "percent" },
          ]}
          rows={report.categories.items}
          footer={{
            name: "รวม",
            amount: report.categories.total,
            percent: null,
          }}
          empty="ไม่มีค่าใช้จ่ายในช่วงนี้"
        />
      </Card>

      <Card title="หนี้บัตรเครดิต" action={exportBtn("cards")}>
        <DataTable
          label="ตารางหนี้บัตรเครดิต"
          columns={[
            { key: "name", label: "บัตร" },
            { key: "bank", label: "ธนาคาร" },
            MONEY("credit_limit", "วงเงิน"),
            MONEY("total_owed", "ยอดค้าง"),
            { key: "utilization_percent", label: "ใช้วงเงิน", kind: "percent" },
          ]}
          rows={d.cards}
          empty="ยังไม่มีบัตรเครดิต"
        />
      </Card>

      <Card title="ภาระผ่อนชำระและดอกเบี้ย" action={exportBtn("installments")}>
        <p className="mb-2 text-sm">
          ดอกเบี้ยที่จ่ายแล้วทั้งหมด{" "}
          <span className="font-semibold">{d.installments.interest_paid}</span>{" "}
          บาท · เงินต้นคงเหลือ{" "}
          <span className="font-semibold">
            {d.installments.remaining_principal}
          </span>{" "}
          บาท · ดอกเบี้ยที่ยังต้องจ่าย{" "}
          <span className="font-semibold">
            {d.installments.remaining_interest}
          </span>{" "}
          บาท
        </p>
        <DataTable
          label="ตารางภาระผ่อนชำระ"
          columns={[
            { key: "name", label: "แผน" },
            { key: "status", label: "สถานะ" },
            { key: "remaining_installments", label: "งวดคงเหลือ", kind: "int" },
            MONEY("remaining_principal", "เงินต้นคงเหลือ"),
            MONEY("remaining_interest", "ดอกเบี้ยคงเหลือ"),
            MONEY("remaining_fees", "ค่าธรรมเนียมคงเหลือ"),
            MONEY("interest_paid", "ดอกเบี้ยที่จ่ายแล้ว"),
          ]}
          rows={d.installments.plans.map((p) => ({
            ...p,
            status: STATUS[p.status] ?? p.status,
          }))}
          empty="ไม่มีแผนผ่อน"
        />
        <div className="mt-2 flex justify-end">
          {exportBtn("debt_projection")}
        </div>
      </Card>

      <Card title="เงินออม" action={exportBtn("savings")}>
        <DataTable
          label="ตารางเป้าหมายออม"
          columns={[
            { key: "name", label: "เป้าหมาย" },
            MONEY("target_amount", "เป้าหมาย"),
            MONEY("saved_amount", "ออมแล้ว"),
            { key: "percent", label: "ความสำเร็จ", kind: "percent" },
          ]}
          rows={report.savings.goals}
          empty="ยังไม่มีเป้าหมายออม"
        />
        <div className="mt-2 flex justify-end">
          {exportBtn("savings_monthly")}
        </div>
      </Card>

      <LazyReportCharts
        report={report}
        charts={["monthly", "categories", "projection", "savings"]}
      />
    </div>
  );
}

export default function ReportsPage() {
  const online = useOnlineStatus();
  const { state: sync } = useSync();
  const [range, setRange] = useState(() => presetRange(6, todayBangkok()));
  const [draft, setDraft] = useState(range);
  const [errors, setErrors] = useState<{ from?: string; to?: string }>({});
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const fetcher = useCallback(
    (signal: AbortSignal) => fetchReport(range.from, range.to, signal),
    [range],
  );
  const { view, reload } = useSnapshotQuery({
    key: `report:${range.from}:${range.to}`,
    fetcher,
    schema: reportSchema,
  });

  function apply(next: { from: string; to: string }) {
    const result = validateRange(next.from, next.to);
    if (!result.ok) {
      setErrors(result.errors);

      return;
    }
    setErrors({});
    setRange(result.value);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    apply(draft);
  }

  async function run(action: () => Promise<void>) {
    setExporting(true);
    setExportError(null);
    try {
      await action();
    } catch (e) {
      setExportError(errorText(e));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">รายงาน</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ช่วงเวลา {formatMonth(range.from)} – {formatMonth(range.to)}{" "}
            (เดือนปฏิทิน) คำนวณโดย Server
          </p>
        </div>
        <Button
          className="gap-2"
          variant="secondary"
          disabled={!online || exporting || view.status !== "ready"}
          onClick={() => void run(() => exportExcel(range.from, range.to))}
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          ส่งออก Excel (ทุกรายงาน)
        </Button>
      </header>

      <div className="space-y-3">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="ช่วงเวลาที่ตั้งไว้"
        >
          {PRESETS.map((n) => (
            <Button
              key={n}
              variant="secondary"
              onClick={() => {
                const next = presetRange(n, todayBangkok());
                setDraft(next);
                apply(next);
              }}
            >
              {n} เดือนล่าสุด
            </Button>
          ))}
        </div>
        <form
          onSubmit={submit}
          noValidate
          aria-label="เลือกช่วงเวลา"
          className="flex flex-wrap items-start gap-3"
        >
          <TextField
            label="ตั้งแต่เดือน"
            type="month"
            value={draft.from}
            onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
            error={errors.from}
          />
          <TextField
            label="ถึงเดือน"
            type="month"
            value={draft.to}
            onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
            error={errors.to}
          />
          <Button type="submit" className="mt-6">
            แสดงรายงาน
          </Button>
        </form>
      </div>

      {exportError ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {exportError}
        </p>
      ) : null}
      {!online ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          ออฟไลน์อยู่ การส่งออกไฟล์ต้องเชื่อมต่ออินเทอร์เน็ต
        </p>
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
        <>
          <StaleNotice savedAt={view.savedAt} pending={sync.pending} />
          {view.savedAt ? (
            <p className="text-xs text-slate-500">
              บันทึกในเครื่องเมื่อ {formatDateTime(view.savedAt)}
            </p>
          ) : null}
          <ReportBody
            report={view.data}
            disabled={!online || exporting}
            onExport={(section) =>
              void run(() => exportCsv(range.from, range.to, section))
            }
          />
        </>
      ) : null}
    </div>
  );
}
