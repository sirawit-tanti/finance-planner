import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { IdbBackend } from "./idbBackend";
import { LocalStore } from "./localStore";

let counter = 0;
const newId = (): string => `id-${++counter}`;
let dbCounter = 0;
const freshName = (): string => `test-db-${++dbCounter}`;

describe("IdbBackend", () => {
  it("runs the same store logic on a real IndexedDB", async () => {
    const store = new LocalStore(await IdbBackend.open(freshName()), newId);

    const created = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "ข้าว", amount: "120.50" },
    });
    expect(created?.seq).toEqual(expect.any(Number));
    expect(await store.counts()).toEqual({ pending: 1, failed: 0 });

    const [batch] = await store.nextPushBatch(10);
    await store.completeOp(batch!.seq, {
      id: "t1",
      version: 1,
      deleted_at: null,
      name: "ข้าว",
      amount: "120.50",
    });

    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
    expect(await store.listRecords("transactions")).toHaveLength(1);
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 1,
      dirty: false,
    });
    store.close();
  });

  it("keeps the outbox and the mirror after the app is closed and opened again", async () => {
    const name = freshName();
    const first = new LocalStore(await IdbBackend.open(name), newId);
    const op = await first.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });
    const deviceId = await first.deviceId();
    first.close();

    const second = new LocalStore(await IdbBackend.open(name), newId);

    expect(await second.counts()).toEqual({ pending: 1, failed: 0 });
    expect((await second.nextPushBatch(10))[0]?.opId).toBe(op?.opId);
    expect(await second.deviceId()).toBe(deviceId);
    expect(await second.getRecord("transactions", "t1")).toMatchObject({
      dirty: true,
    });
    second.close();
  });

  it("keeps databases of different users apart", async () => {
    const a = new LocalStore(await IdbBackend.open(freshName()), newId);
    const b = new LocalStore(await IdbBackend.open(freshName()), newId);

    await a.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });

    expect(await b.counts()).toEqual({ pending: 0, failed: 0 });
    a.close();
    b.close();
  });

  it("rolls back everything a failed transaction wrote", async () => {
    const backend = await IdbBackend.open(freshName());

    await expect(
      backend.transaction(async (tx) => {
        await tx.setMeta("k", 1);
        await tx.addOp({
          opId: "o",
          entity: "transactions",
          entityId: "e",
          action: "create",
          baseVersion: null,
          payload: {},
          previous: null,
          status: "pending",
          attempts: 0,
          createdAt: "now",
        });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    const left = await backend.transaction(async (tx) => ({
      meta: await tx.getMeta("k"),
      ops: await tx.listOps(),
    }));
    expect(left.meta).toBeUndefined();
    expect(left.ops).toHaveLength(0);
    backend.close();
  });

  it("clear empties every store", async () => {
    const store = new LocalStore(await IdbBackend.open(freshName()), newId);
    await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });
    await store.saveSnapshot("dashboard", { a: 1 }, 1);

    await store.clear();

    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
    expect(await store.getSnapshot("dashboard")).toBeUndefined();
    store.close();
  });
});
