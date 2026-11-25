import { lazy, Suspense } from "react";
import type { ChartsProps } from "./ForecastCharts";

// Recharts is the heaviest dependency: it loads (and is cached for offline use) as a separate chunk.
const Charts = lazy(() => import("./ForecastCharts"));

export function LazyCharts(props: ChartsProps) {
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
