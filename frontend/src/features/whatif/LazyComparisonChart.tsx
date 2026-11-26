import { lazy, Suspense } from "react";
import type { Comparison } from "../installments/schemas";

const Chart = lazy(() => import("./ComparisonChart"));

export function LazyComparisonChart({
  comparison,
}: {
  comparison: Comparison;
}) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-500 dark:text-slate-400">
          กำลังโหลดกราฟ...
        </p>
      }
    >
      <Chart comparison={comparison} />
    </Suspense>
  );
}
