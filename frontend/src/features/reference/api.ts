import { apiRequest } from "../../lib/api/client";

// These need the server (online only); the answer is not used: the next sync brings the new row into the mirror.
export function createAccount(body: Record<string, unknown>): Promise<void> {
  return apiRequest("/api/accounts", { method: "POST", body });
}

export function createCard(body: Record<string, unknown>): Promise<void> {
  return apiRequest("/api/credit-cards", { method: "POST", body });
}

export function patchStatement(
  id: string,
  body: Record<string, unknown>,
): Promise<void> {
  return apiRequest(`/api/statements/${id}`, { method: "PATCH", body });
}
