import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../auth/session";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { downloadFile } from "./download";
import { ApiError, NetworkError } from "./errors";

let clicked: string[];

beforeEach(() => {
  clicked = [];
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this.download);
  });
});

afterEach(() => vi.restoreAllMocks());

describe("downloadFile", () => {
  it("sends the token and the query, then saves the file under the given name", async () => {
    setSession("tok", testUser);
    const fetchMock = stubFetch(() => new Response("a,b", { status: 200 }));

    await downloadFile(
      "/api/reports/export",
      { from: "2026-10", format: "csv", section: undefined },
      "x.csv",
    );

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "http://localhost:8000/api/reports/export?from=2026-10&format=csv",
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer tok",
    );
    expect(clicked).toEqual(["x.csv"]);
  });

  it("turns an error answer into an ApiError and a dropped connection into a NetworkError", async () => {
    stubFetch(() => jsonResponse({ message: "เลือกได้ไม่เกิน 36 เดือน" }, 422));
    const error = await downloadFile("/x", {}, "a").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe("เลือกได้ไม่เกิน 36 เดือน");

    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(downloadFile("/x", {}, "a")).rejects.toBeInstanceOf(
      NetworkError,
    );
    expect(clicked).toEqual([]);
  });
});
