import { apiRequest } from "../../lib/api/client";
import {
  quoteSchema,
  simulationSchema,
  type PayoffQuote,
  type Simulation,
} from "./schemas";

// All of these need the server (online only). After a change the caller syncs so the mirror catches up.

export async function simulatePlan(
  body: Record<string, unknown>,
  months: number,
  signal?: AbortSignal,
): Promise<Simulation> {
  const response = await apiRequest("/api/installments/simulate", {
    method: "POST",
    body: { ...body, months },
    schema: simulationSchema,
    signal,
  });

  return response.data;
}

export function createPlan(body: Record<string, unknown>): Promise<void> {
  return apiRequest("/api/installments", { method: "POST", body });
}

export async function fetchPayoffQuote(
  planId: string,
  interestDiscount: string,
  earlyFee: string,
): Promise<PayoffQuote> {
  const response = await apiRequest(
    `/api/installments/${planId}/payoff-quote`,
    {
      query: { interest_discount: interestDiscount, early_fee: earlyFee },
      schema: quoteSchema,
    },
  );

  return response.data;
}

export function payInstallment(
  planId: string,
  scheduleItemId: string,
  paymentDate: string,
): Promise<void> {
  return apiRequest(`/api/installments/${planId}/payments`, {
    method: "POST",
    body: { schedule_item_id: scheduleItemId, payment_date: paymentDate },
  });
}

export function payoffPlan(
  planId: string,
  paymentDate: string,
  interestDiscount: string,
  earlyFee: string,
): Promise<void> {
  return apiRequest(`/api/installments/${planId}/payoff`, {
    method: "POST",
    body: {
      payment_date: paymentDate,
      interest_discount: interestDiscount,
      early_fee: earlyFee,
    },
  });
}

export function cancelPlan(planId: string): Promise<void> {
  return apiRequest(`/api/installments/${planId}`, { method: "DELETE" });
}
