import { apiRequest } from "../../lib/api/client";
import { settingsResponseSchema, type Settings } from "./schemas";

export async function fetchSettings(signal?: AbortSignal): Promise<Settings> {
  return (
    await apiRequest("/api/settings", {
      schema: settingsResponseSchema,
      signal,
    })
  ).data;
}

export async function saveSettings(
  body: Record<string, unknown>,
): Promise<Settings> {
  return (
    await apiRequest("/api/settings", {
      method: "PUT",
      body,
      schema: settingsResponseSchema,
    })
  ).data;
}

/** The whole backup is returned untouched (its checksum depends on exactly these values). */
export function fetchBackup(): Promise<Record<string, unknown>> {
  return apiRequest<Record<string, unknown>>("/api/backup");
}

export function restoreBackup(backup: unknown): Promise<void> {
  return apiRequest("/api/backup/restore", {
    method: "POST",
    body: { backup },
  });
}
