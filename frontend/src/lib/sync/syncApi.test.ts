import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import { jsonResponse, stubFetch } from "../../test/mockApi";
import { httpSyncApi } from "./syncApi";

describe("httpSyncApi", () => {
  it("posts the batch and returns the per-operation results", async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse({
        data: {
          results: [
            {
              op_id: "o1",
              entity: "transactions",
              entity_id: "e1",
              action: "create",
              status: "applied",
              server_row: { id: "e1", version: 1 },
            },
            {
              op_id: "o2",
              entity: "transactions",
              entity_id: "e2",
              action: "update",
              status: "conflict",
              code: "version_mismatch",
              message: "x",
              server_row: null,
            },
          ],
        },
      }),
    );

    const results = await httpSyncApi.push("phone-1", [
      {
        op_id: "o1",
        entity: "transactions",
        entity_id: "e1",
        action: "create",
        payload: { name: "x" },
      },
    ]);

    expect(results.map((r) => r.status)).toEqual(["applied", "conflict"]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8000/api/sync/push");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      device_id: "phone-1",
      ops: [
        {
          op_id: "o1",
          entity: "transactions",
          entity_id: "e1",
          action: "create",
          payload: { name: "x" },
        },
      ],
    });
  });

  it("surfaces an invalid envelope (422) as an ApiError", async () => {
    stubFetch(() =>
      jsonResponse({ message: "invalid", errors: { ops: ["required"] } }, 422),
    );

    const error = await httpSyncApi.push("d", []).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).errors.ops).toEqual(["required"]);
  });

  it("pulls with the cursor and the limit and validates the page", async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse({
        data: {
          changes: [
            {
              entity: "transactions",
              id: "e1",
              version: 2,
              server_seq: 9,
              deleted: false,
              data: { id: "e1" },
            },
          ],
          next_cursor: 9,
          has_more: false,
          data_version: 3,
          settings: null,
          server_time: "2026-11-19T12:00:00+00:00",
        },
      }),
    );

    const page = await httpSyncApi.pull(4, 500);

    expect(page.next_cursor).toBe(9);
    expect(page.changes[0]?.id).toBe("e1");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8000/api/sync/pull?cursor=4&limit=500",
    );
  });

  it("rejects a malformed page", async () => {
    stubFetch(() => jsonResponse({ data: { changes: "nope" } }));

    await expect(httpSyncApi.pull(0, 10)).rejects.toBeInstanceOf(ApiError);
  });
});
