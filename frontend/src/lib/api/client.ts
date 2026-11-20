import type { ZodType } from "zod";
import { env } from "../env";
import { getToken } from "../auth/session";
import { ApiError, NetworkError } from "./errors";

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions<T> {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
  /** When given, the response is validated against it (and typed from it). */
  schema?: ZodType<T>;
  signal?: AbortSignal;
}

let onUnauthorized: (() => void) | null = null;

/** The auth provider registers itself here: a 401 on a request that carried a token locks the app. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildUrl(path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) params.set(key, String(value));
  }
  const queryString = params.toString();

  return `${env.VITE_API_URL}${path}${queryString ? `?${queryString}` : ""}`;
}

function defaultMessage(status: number): string {
  if (status === 401) return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";
  if (status === 403) return "ไม่มีสิทธิ์ทำรายการนี้";
  if (status === 404) return "ไม่พบข้อมูลที่ต้องการ";
  if (status === 429) return "ส่งคำขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
  if (status >= 500) return "เซิร์ฟเวอร์ขัดข้อง กรุณาลองใหม่ภายหลัง";

  return "ทำรายการไม่สำเร็จ";
}

function parseFieldErrors(raw: unknown): Record<string, string[]> {
  if (!isRecord(raw)) return {};

  const result: Record<string, string[]> = {};
  for (const [key, value] of Array.isArray(raw) ? [] : Object.entries(raw)) {
    if (Array.isArray(value)) {
      result[key] = value.filter(
        (item): item is string => typeof item === "string",
      );
    }
  }

  return result;
}

function toApiError(status: number, payload: unknown): ApiError {
  const body = isRecord(payload) ? payload : {};
  const errors = parseFieldErrors(body.errors);
  // Only a validation answer carries a message meant for people; others use our Thai text
  // (a server error message can be long and technical).
  const message =
    status === 422 && typeof body.message === "string" && body.message
      ? body.message
      : defaultMessage(status);

  return new ApiError(status, message, errors);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function apiRequest<T = void>(
  path: string,
  options: RequestOptions<T> = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new NetworkError();
  }

  if (response.status === 204) return undefined as T;

  const payload = await readJson(response);

  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    throw toApiError(response.status, payload);
  }

  if (!options.schema) return payload as T;

  const parsed = options.schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(500, "ข้อมูลที่ได้จากเซิร์ฟเวอร์มีรูปแบบไม่ถูกต้อง");
  }

  return parsed.data;
}
