import { z } from "zod";
import { apiRequest } from "../../lib/api/client";
import { moneyString } from "../../lib/api/schemas";
import { comparisonSchema } from "../installments/schemas";
import type { ChangeBody } from "./changes";

const summarySchema = z.object({
  final_closing: moneyString,
  lowest_balance: moneyString,
  risk_months: z.array(z.string()),
});

const runSchema = z.object({
  data: z.object({
    from: z.string(),
    horizon_months: z.number(),
    before: summarySchema,
    after: summarySchema,
    comparison: comparisonSchema,
  }),
});
export type WhatIfResult = z.infer<typeof runSchema>["data"];

export async function runWhatIf(
  changes: ChangeBody[],
  months: number,
): Promise<WhatIfResult> {
  const response = await apiRequest("/api/what-if/run", {
    method: "POST",
    body: { months, changes },
    schema: runSchema,
  });

  return response.data;
}

const scenariosSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      changes: z.array(z.record(z.string(), z.unknown())),
    }),
  ),
});
export type Scenario = z.infer<typeof scenariosSchema>["data"][number];

export async function fetchScenarios(
  signal?: AbortSignal,
): Promise<Scenario[]> {
  const response = await apiRequest("/api/scenarios", {
    schema: scenariosSchema,
    signal,
  });

  return response.data;
}

export function saveScenario(
  name: string,
  changes: ChangeBody[],
): Promise<void> {
  return apiRequest("/api/scenarios", {
    method: "POST",
    body: { name, changes },
  });
}

export function deleteScenario(id: string): Promise<void> {
  return apiRequest(`/api/scenarios/${id}`, { method: "DELETE" });
}
