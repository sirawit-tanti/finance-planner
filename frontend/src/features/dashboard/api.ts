import { z } from "zod";
import { apiRequest } from "../../lib/api/client";
import { moneyString } from "../../lib/api/schemas";

// Only the fields this interim page shows; the full dashboard arrives in 4.5c.
const dashboardSchema = z.object({
  data: z.object({
    as_of: z.string(),
    cash_now: moneyString,
    free_to_spend: moneyString,
    emergency_fund: moneyString,
  }),
});

export type DashboardSummary = z.infer<typeof dashboardSchema>["data"];

export async function fetchDashboard(
  signal?: AbortSignal,
): Promise<DashboardSummary> {
  const result = await apiRequest("/api/dashboard", {
    schema: dashboardSchema,
    signal,
  });

  return result.data;
}
