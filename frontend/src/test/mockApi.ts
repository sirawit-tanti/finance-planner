import { vi } from "vitest";

export const testUser = {
  id: "u1",
  name: "สมชาย",
  email: "somchai@example.com",
  data_version: 0,
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type Handler = (
  url: string,
  init?: RequestInit,
) => Response | Promise<Response>;

/** Replaces fetch for one test (setup.ts restores it). A handler that throws behaves like a dropped connection. */
export function stubFetch(handler: Handler) {
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init),
  );
  vi.stubGlobal("fetch", mock);

  return mock;
}
