import { z } from "zod";
import { apiRequest } from "../api/client";
import type { PullPage, PushResult, WireOp } from "./types";

const rowSchema = z.record(z.string(), z.unknown());

const pushResultSchema = z.object({
  op_id: z.string(),
  entity: z.string(),
  entity_id: z.string(),
  action: z.string(),
  status: z.enum(["applied", "conflict", "rejected"]),
  server_row: rowSchema.nullable().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
  replayed: z.boolean().optional(),
});

const pushResponseSchema = z.object({
  data: z.object({ results: z.array(pushResultSchema) }),
});

const pullResponseSchema = z.object({
  data: z.object({
    changes: z.array(
      z.object({
        entity: z.string(),
        id: z.string(),
        version: z.number(),
        server_seq: z.number(),
        deleted: z.boolean(),
        data: rowSchema,
      }),
    ),
    next_cursor: z.number(),
    has_more: z.boolean(),
    data_version: z.number(),
    settings: rowSchema.nullable(),
    server_time: z.string(),
  }),
});

/** What the engine needs from the network. Tests replace it with a fake. */
export interface SyncApi {
  push(deviceId: string, ops: WireOp[]): Promise<PushResult[]>;
  pull(cursor: number, limit: number): Promise<PullPage>;
}

export const httpSyncApi: SyncApi = {
  async push(deviceId, ops) {
    const response = await apiRequest("/api/sync/push", {
      method: "POST",
      body: { device_id: deviceId, ops },
      schema: pushResponseSchema,
    });

    return response.data.results;
  },

  async pull(cursor, limit) {
    const response = await apiRequest("/api/sync/pull", {
      query: { cursor, limit },
      schema: pullResponseSchema,
    });

    return response.data;
  },
};
