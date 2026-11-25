import { apiRequest } from "../../lib/api/client";
import { forecastResponseSchema, type Forecast } from "./schemas";

export interface ForecastParams {
  months: number;
  /** Y-m-d; omitted = today (server side) */
  from?: string;
  /** ignore the server's stored copy and calculate again */
  refresh?: boolean;
}

export async function fetchForecast(
  params: ForecastParams,
  signal?: AbortSignal,
): Promise<Forecast> {
  const response = await apiRequest("/api/forecast", {
    query: {
      months: params.months,
      from: params.from,
      refresh: params.refresh ? 1 : undefined,
    },
    schema: forecastResponseSchema,
    signal,
  });

  return response.data;
}
