import { Button } from "../../components/ui/Button";
import { useAuth } from "../auth/authContext";
import { fetchForecast } from "../forecast/api";
import { forecastSchema, type Forecast } from "../forecast/schemas";
import { useSync } from "../sync/syncContext";
import { useSnapshotQuery } from "../sync/useSnapshotQuery";
import { fetchDashboard } from "./api";
import { DashboardBody } from "./DashboardSections";
import { dashboardSchema } from "./schemas";

// Same key as the Forecast page's default view, so both share one snapshot.
const CHART_KEY = "forecast:today:12";
const fetchChartForecast = (signal: AbortSignal) =>
  fetchForecast({ months: 12 }, signal);
const forecastVersion = (data: Forecast): number => data.data_version;

export default function DashboardPage() {
  const { user } = useAuth();
  const { state: sync } = useSync();
  const { view, reload } = useSnapshotQuery({
    key: "dashboard",
    fetcher: fetchDashboard,
    schema: dashboardSchema,
  });
  const chart = useSnapshotQuery({
    key: CHART_KEY,
    fetcher: fetchChartForecast,
    schema: forecastSchema,
    dataVersion: forecastVersion,
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">ภาพรวมการเงิน</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          สวัสดี {user?.name}
        </p>
      </header>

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
        <DashboardBody
          data={view.data}
          savedAt={view.savedAt}
          pending={sync.pending}
          chart={chart.view}
        />
      ) : null}
    </div>
  );
}
