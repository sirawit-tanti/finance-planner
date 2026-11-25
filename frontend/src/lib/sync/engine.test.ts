import { beforeEach, describe, expect, it } from "vitest";
import { NetworkError } from "../api/errors";
import { SyncEngine } from "./engine";
import { LocalStore } from "./localStore";
import { MemoryBackend } from "./memoryBackend";
import type { SyncApi } from "./syncApi";
import type { PullPage, PushResult, Row, WireOp } from "./types";

const emptyPage = (cursor: number): PullPage => ({
  changes: [],
  next_cursor: cursor,
  has_more: false,
  data_version: 0,
  settings: null,
  server_time: "t",
});

function applied(op: WireOp): PushResult {
  // Like the real server: a create is version 1, every later change is base_version + 1.
  const version = op.action === "create" ? 1 : (op.base_version ?? 0) + 1;

  return {
    op_id: op.op_id,
    entity: op.entity,
    entity_id: op.entity_id,
    action: op.action,
    status: "applied",
    server_row: {
      ...(op.payload ?? {}),
      id: op.entity_id,
      version,
      deleted_at: op.action === "delete" ? "2026-11-19T12:00:00+00:00" : null,
    },
  };
}

class FakeApi implements SyncApi {
  pushes: { deviceId: string; ops: WireOp[] }[] = [];
  pulls: { cursor: number; limit: number }[] = [];
  pages: PullPage[] = [];
  failNextPush: Error | null = null;
  onPush: (ops: WireOp[]) => PushResult[] = (ops) =>
    ops.map((op) => applied(op));

  async push(deviceId: string, ops: WireOp[]): Promise<PushResult[]> {
    this.pushes.push({ deviceId, ops });
    if (this.failNextPush) {
      const error = this.failNextPush;
      this.failNextPush = null;
      throw error;
    }

    return this.onPush(ops);
  }

  async pull(cursor: number, limit: number): Promise<PullPage> {
    this.pulls.push({ cursor, limit });

    return this.pages.shift() ?? emptyPage(cursor);
  }
}

let counter = 0;
const newId = (): string => `n-${++counter}`;
let store: LocalStore;
let api: FakeApi;
let engine: SyncEngine;
let online: boolean;

beforeEach(() => {
  counter = 0;
  online = true;
  store = new LocalStore(new MemoryBackend(), newId);
  api = new FakeApi();
  engine = new SyncEngine({
    store,
    api,
    isOnline: () => online,
    newId,
    syncOnEnqueue: false,
  });
});

async function seed(
  id: string,
  version = 1,
  data: Row = { name: "ข้าว", amount: "100.00" },
) {
  await store.applyPull(
    [
      {
        entity: "transactions",
        id,
        version,
        server_seq: version,
        deleted: false,
        data: { id, version, ...data },
      },
    ],
    { cursor: 0, dataVersion: 0, settings: null, serverTime: "t" },
  );
}

const create = (id: string) =>
  ({
    entity: "transactions",
    action: "create",
    entityId: id,
    payload: { name: "ข้าว", amount: "120.50" },
  }) as const;

describe("syncing", () => {
  it("pushes the queue, pulls, and reports what happened", async () => {
    await engine.enqueue(create("t1"));
    expect(engine.getState()).toMatchObject({ pending: 1, failed: 0 });

    await engine.syncNow();

    expect(api.pushes).toHaveLength(1);
    const sent = api.pushes[0]!.ops[0]!;
    expect(sent).toMatchObject({
      entity: "transactions",
      entity_id: "t1",
      action: "create",
      payload: { name: "ข้าว", amount: "120.50" },
    });
    expect(sent).not.toHaveProperty("base_version");
    expect(api.pulls).toHaveLength(1);
    expect(engine.getState()).toMatchObject({
      status: "idle",
      pending: 0,
      failed: 0,
      lastError: null,
    });
    expect(engine.getState().lastRun).toMatchObject({
      applied: 1,
      failed: 0,
      error: null,
    });
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 1,
      dirty: false,
    });
  });

  it("does nothing while offline", async () => {
    online = false;
    await engine.enqueue(create("t1"));

    await engine.syncNow();

    expect(api.pushes).toHaveLength(0);
    expect(api.pulls).toHaveLength(0);
    expect(engine.getState()).toMatchObject({ pending: 1, status: "idle" });
  });

  it("retries a dropped connection with the SAME op id (that is what prevents duplicates)", async () => {
    await engine.enqueue(create("t1"));
    api.failNextPush = new NetworkError();

    await engine.syncNow();
    expect(engine.getState()).toMatchObject({ status: "error", pending: 1 });
    expect(engine.getState().lastRun?.error).toEqual(expect.any(String));

    await engine.syncNow();

    expect(api.pushes).toHaveLength(2);
    expect(api.pushes[1]!.ops[0]!.op_id).toBe(api.pushes[0]!.ops[0]!.op_id);
    expect(engine.getState()).toMatchObject({ status: "idle", pending: 0 });
  });

  it("tells the user once when it starts failing, not on every retry", async () => {
    await engine.enqueue(create("t1"));
    api.failNextPush = new NetworkError();
    await engine.syncNow();
    const first = engine.getState().lastRun;

    api.failNextPush = new NetworkError();
    await engine.syncNow();

    expect(engine.getState().lastRun?.id).toBe(first?.id);
  });

  it("parks a conflict, still applies the other records, and lists the failure", async () => {
    await seed("t1", 1);
    await engine.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "mine" },
    });
    await engine.enqueue(create("t2"));
    api.onPush = (ops) =>
      ops.map(
        (op): PushResult =>
          op.entity_id === "t1"
            ? {
                op_id: op.op_id,
                entity: op.entity,
                entity_id: op.entity_id,
                action: op.action,
                status: "conflict",
                code: "version_mismatch",
                message: "ข้อมูลบน Server ถูกแก้ไขไปแล้ว",
                server_row: {
                  id: "t1",
                  version: 2,
                  deleted_at: null,
                  name: "server",
                },
              }
            : applied(op),
      );

    await engine.syncNow();

    expect(engine.getState()).toMatchObject({ pending: 0, failed: 1 });
    expect(engine.getState().lastRun).toMatchObject({ applied: 1, failed: 1 });
    expect(await store.getRecord("transactions", "t2")).toMatchObject({
      dirty: false,
      version: 1,
    });
    const failed = await engine.listFailed();
    expect(failed).toHaveLength(1);
    expect(failed[0]?.result?.code).toBe("version_mismatch");

    await engine.resolve(failed[0]!.seq, "useServer");

    expect(engine.getState().failed).toBe(0);
    expect((await store.getRecord("transactions", "t1"))?.data.name).toBe(
      "server",
    );
  });

  it('a "blocked" result is queued again under a new op id and does not loop', async () => {
    await engine.enqueue(create("t1"));
    const original = (await store.nextPushBatch(10))[0]!.opId;
    api.onPush = (ops) =>
      ops.map((op) => ({
        op_id: op.op_id,
        entity: op.entity,
        entity_id: op.entity_id,
        action: op.action,
        status: "conflict" as const,
        code: "blocked",
        server_row: null,
      }));

    await engine.syncNow();

    expect(api.pushes).toHaveLength(1);
    expect(engine.getState()).toMatchObject({ pending: 1, failed: 0 });
    expect((await store.nextPushBatch(10))[0]!.opId).not.toBe(original);
  });

  it("sends a second edit of the same record in a later round, on the version the server returned", async () => {
    await seed("t1", 1);
    await engine.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "a" },
    });
    await engine.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "b" },
    });

    await engine.syncNow();

    expect(api.pushes).toHaveLength(2);
    expect(api.pushes[0]!.ops).toHaveLength(1);
    expect(api.pushes[0]!.ops[0]).toMatchObject({ base_version: 1 });
    expect(api.pushes[1]!.ops[0]).toMatchObject({ base_version: 2 });
  });

  it("pulls page after page and remembers the cursor", async () => {
    api.pages = [
      {
        changes: [
          {
            entity: "transactions",
            id: "a",
            version: 1,
            server_seq: 5,
            deleted: false,
            data: { id: "a", version: 1 },
          },
        ],
        next_cursor: 10,
        has_more: true,
        data_version: 3,
        settings: null,
        server_time: "t",
      },
      {
        changes: [
          {
            entity: "transactions",
            id: "b",
            version: 1,
            server_seq: 15,
            deleted: false,
            data: { id: "b", version: 1 },
          },
        ],
        next_cursor: 20,
        has_more: false,
        data_version: 7,
        settings: { currency: "THB" },
        server_time: "t",
      },
    ];

    await engine.syncNow();

    expect(api.pulls.map((p) => p.cursor)).toEqual([0, 10]);
    expect(await store.cursor()).toBe(20);
    expect(await store.getMeta("dataVersion")).toBe(7);
    expect(await store.listRecords("transactions")).toHaveLength(2);
    expect(engine.getState().lastRun).toBeNull(); // pulling alone is not worth a toast
  });

  it("a call during a run joins it and causes exactly one more run", async () => {
    const first = engine.syncNow();
    const second = engine.syncNow();

    await Promise.all([first, second]);

    expect(api.pulls).toHaveLength(2);
  });
});

describe("state and housekeeping", () => {
  it("notifies subscribers, and stops after unsubscribe", async () => {
    let calls = 0;
    const unsubscribe = engine.subscribe(() => {
      calls++;
    });

    await engine.enqueue(create("t1"));
    expect(calls).toBeGreaterThan(0);

    unsubscribe();
    const before = calls;
    await engine.enqueue(create("t2"));
    expect(calls).toBe(before);
  });

  it("wipe forgets the queue and the mirror", async () => {
    await engine.enqueue(create("t1"));

    await engine.wipe();

    expect(engine.getState()).toMatchObject({ pending: 0, failed: 0 });
    expect(
      await store.listRecords("transactions", { includeDeleted: true }),
    ).toHaveLength(0);
  });

  it("starts a sync by itself after a local change when allowed", async () => {
    const auto = new SyncEngine({ store, api, isOnline: () => online, newId });

    await auto.enqueue(create("t1"));
    await auto.syncNow(); // joins the run that enqueue started

    expect(api.pushes.length).toBeGreaterThanOrEqual(1);
    expect(auto.getState().pending).toBe(0);
  });
});
