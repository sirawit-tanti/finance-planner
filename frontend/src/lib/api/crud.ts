import { apiRequest } from "./client";

// Online-only writes. The caller syncs afterwards so the local mirror catches up.

export function createRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<void> {
  return apiRequest(path, { method: "POST", body });
}

export function updateRecord(
  path: string,
  id: string,
  body: Record<string, unknown>,
): Promise<void> {
  return apiRequest(`${path}/${id}`, { method: "PUT", body });
}

export function deleteRecord(path: string, id: string): Promise<void> {
  return apiRequest(`${path}/${id}`, { method: "DELETE" });
}
