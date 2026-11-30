import { apiRequest } from "../../lib/api/client";
import { downloadFile } from "../../lib/api/download";
import {
  reportResponseSchema,
  type ExportSection,
  type Report,
} from "./schemas";

export async function fetchReport(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<Report> {
  return (
    await apiRequest("/api/reports", {
      query: { from, to },
      schema: reportResponseSchema,
      signal,
    })
  ).data;
}

export function exportCsv(
  from: string,
  to: string,
  section: ExportSection,
): Promise<void> {
  return downloadFile(
    "/api/reports/export",
    { from, to, format: "csv", section },
    `finance-report_${section}_${from}_${to}.csv`,
  );
}

export function exportExcel(from: string, to: string): Promise<void> {
  return downloadFile(
    "/api/reports/export",
    { from, to, format: "xlsx" },
    `finance-report_${from}_${to}.xlsx`,
  );
}
