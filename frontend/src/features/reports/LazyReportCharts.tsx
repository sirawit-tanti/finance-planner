import { lazy, Suspense } from "react";
import type { Report } from "./schemas";
import type { ReportChartKind } from "./ReportCharts";

const Charts = lazy(() => import("./ReportCharts"));

export function LazyReportCharts(props: {
  report: Report;
  charts: ReportChartKind[];
}) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-500 dark:text-slate-400">
          กำลังโหลดกราฟ...
        </p>
      }
    >
      <Charts {...props} />
    </Suspense>
  );
}
