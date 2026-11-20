import { z } from "zod";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSession, setSession } from "../auth/session";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { apiRequest, setUnauthorizedHandler } from "./client";
import { ApiError, NetworkError } from "./errors";

afterEach(() => {
  setUnauthorizedHandler(null);
  clearSession();
});

describe("apiRequest", () => {
  it("sends the bearer token and a JSON body, and validates the answer", async () => {
    setSession("tok123", testUser);
    const fetchMock = stubFetch(() => jsonResponse({ ok: true }));

    const result = await apiRequest("/api/x", {
      method: "POST",
      body: { a: 1 },
      schema: z.object({ ok: z.boolean() }),
    });

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8000/api/x");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer tok123",
    );
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
  });

  it("builds the query string and skips empty values", async () => {
    const fetchMock = stubFetch(() => jsonResponse({}));

    await apiRequest("/api/transactions", {
      query: { month: "2026-11", category_id: undefined, per_page: 20 },
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8000/api/transactions?month=2026-11&per_page=20",
    );
  });

  it("turns a 422 into an ApiError with the field messages", async () => {
    stubFetch(() =>
      jsonResponse(
        { message: "invalid", errors: { email: ["อีเมลซ้ำ"] } },
        422,
      ),
    );

    const error = await apiRequest("/api/auth/register").catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(422);
    expect((error as ApiError).errors.email).toEqual(["อีเมลซ้ำ"]);
  });

  it("uses a Thai message for server errors instead of the raw server text", async () => {
    stubFetch(() =>
      jsonResponse({ message: "SQLSTATE[23505] very technical" }, 500),
    );

    const error = (await apiRequest("/api/x").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.message).toBe("เซิร์ฟเวอร์ขัดข้อง กรุณาลองใหม่ภายหลัง");
  });

  it("calls the unauthorized handler on a 401 only when a token was sent", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubFetch(() => jsonResponse({ message: "Unauthenticated." }, 401));

    await apiRequest("/api/x").catch(() => undefined);
    expect(handler).not.toHaveBeenCalled();

    setSession("tok", testUser);
    await apiRequest("/api/x").catch(() => undefined);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("reports a dropped connection as a NetworkError", async () => {
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });

    await expect(apiRequest("/api/x")).rejects.toBeInstanceOf(NetworkError);
  });

  it("returns undefined for 204", async () => {
    stubFetch(() => jsonResponse(null, 204));

    await expect(
      apiRequest("/api/auth/logout", { method: "POST" }),
    ).resolves.toBeUndefined();
  });

  it("rejects an answer that does not match the schema", async () => {
    stubFetch(() => jsonResponse({ ok: "yes" }));

    const error = await apiRequest("/api/x", {
      schema: z.object({ ok: z.boolean() }),
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(500);
  });
});
