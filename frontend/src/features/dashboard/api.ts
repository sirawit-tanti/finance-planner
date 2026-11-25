import { apiRequest } from "../../lib/api/client";
import { dashboardResponseSchema, type Dashboard } from "./schemas";

export async function fetchDashboard(signal?: AbortSignal): Promise<Dashboard> {
  const response = await apiRequest("/api/dashboard", {
    schema: dashboardResponseSchema,
    signal,
  });

  return response.data;
}
