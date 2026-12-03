import { beforeEach, describe, expect, it } from "vitest";
import { canResend, LocalStore, type PullMeta } from "./localStore";
import { MemoryBackend } from "./memoryBackend";
import type { PullChange, Row } from "./types";

let counter = 0;
const newId = (): string => `id-${++counter}`;
let store: LocalStore;

beforeEach(() => {
  counter = 0;
  store = new LocalStore(new MemoryBackend(), newId);
});

const meta = (cursor = 0): PullMeta => ({
  cursor,
  dataVersion: 1,
  settings: null,
  serverTime: "2026-11-19T12:00:00+00:00",
});

function change(
  id: string,
  version: number,
  data: Row = {},
  deleted = false,
): PullChange {
  return {
    entity: "transactions",
    id,
    version,
    server_seq: version,
    deleted,
    data: { id, version, ...data },
  };
}

/** A row the server already has (version 1+), in the mirror and not dirty. */
async function seed(
  id: string,
  version = 1,
  data: Row = { name: "ข้าว", amount: "100.00" },
) {
  await store.applyPull([change(id, version, data)], meta());
}

describe("enqueue", () => {
  it("a create is applied to the mirror at once and queued without a base version", async () => {
    const op = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "ข้าว", amount: "120.50" },
    });

    expect(op).toMatchObject({
      action: "create",
      baseVersion: null,
      previous: null,
      status: "pending",
      attempts: 0,
    });
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 0,
      dirty: true,
      deleted: false,
      data: { id: "t1", name: "ข้าว", amount: "120.50" },
    });
    expect(await store.counts()).toEqual({ pending: 1, failed: 0 });
  });

  it("an update keeps the row version as base and remembers the previous row", async () => {
    await seed("t1", 3);

    const op = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "แกง" },
    });

    expect(op?.baseVersion).toBe(3);
    expect(op?.previous?.data.name).toBe("ข้าว");
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      dirty: true,
      data: { name: "แกง", amount: "100.00" },
    });
  });

  it("editing a never-synced create folds into the create instead of queuing a second op", async () => {
    const created = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a", amount: "10" },
    });
    const edited = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { amount: "20" },
    });

    expect(edited?.seq).toBe(created?.seq);
    const batch = await store.nextPushBatch(10);
    expect(batch).toHaveLength(1);
    expect(batch[0]?.payload).toEqual({ name: "a", amount: "20" });
  });

  it("deleting a never-synced create cancels it: nothing to send, nothing left", async () => {
    await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });

    const result = await store.enqueue({
      entity: "transactions",
      action: "delete",
      entityId: "t1",
    });

    expect(result).toBeNull();
    expect(await store.getRecord("transactions", "t1")).toBeUndefined();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("deleting a synced row hides it but keeps it as a pending delete", async () => {
    await seed("t1", 2);

    const op = await store.enqueue({
      entity: "transactions",
      action: "delete",
      entityId: "t1",
    });

    expect(op).toMatchObject({ action: "delete", baseVersion: 2, payload: {} });
    expect(await store.listRecords("transactions")).toHaveLength(0);
    expect(
      await store.listRecords("transactions", { includeDeleted: true }),
    ).toHaveLength(1);
  });

  it("refuses to edit a row that has an unresolved failure, or a row that does not exist", async () => {
    await seed("t1");
    const op = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "x" },
    });
    await store.failOp(op!.seq, "rejected", { code: "validation" });

    await expect(
      store.enqueue({
        entity: "transactions",
        action: "update",
        entityId: "t1",
        payload: { name: "y" },
      }),
    ).rejects.toThrow();
    await expect(
      store.enqueue({
        entity: "transactions",
        action: "update",
        entityId: "nope",
        payload: {},
      }),
    ).rejects.toThrow();
  });
});

describe("nextPushBatch", () => {
  it("sends one op per record, oldest first, and skips records with a failure", async () => {
    await seed("a");
    await seed("b");
    await seed("c");
    const a1 = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "a",
      payload: { name: "1" },
    });
    await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "a",
      payload: { name: "2" },
    });
    const b1 = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "b",
      payload: { name: "3" },
    });
    await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "c",
      payload: { name: "4" },
    });
    await store.failOp(b1!.seq, "conflict", { code: "version_mismatch" });

    const batch = await store.nextPushBatch(10);

    expect(batch.map((o) => o.entityId)).toEqual(["a", "c"]);
    expect(batch[0]?.seq).toBe(a1?.seq);
  });

  it("respects the limit", async () => {
    for (const id of ["a", "b", "c"]) {
      await store.enqueue({
        entity: "transactions",
        action: "create",
        entityId: id,
        payload: { name: id },
      });
    }

    expect(await store.nextPushBatch(2)).toHaveLength(2);
  });
});

describe("completeOp", () => {
  it("moves the record and the later op onto the version the server returned", async () => {
    await seed("t1", 1);
    const first = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "a" },
    });
    await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "b" },
    });

    await store.completeOp(first!.seq, {
      id: "t1",
      version: 2,
      deleted_at: null,
      name: "a",
    });

    const [next] = await store.nextPushBatch(10);
    expect(next?.baseVersion).toBe(2);
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 2,
      dirty: true,
      data: { name: "b" },
    });

    await store.completeOp(next!.seq, {
      id: "t1",
      version: 3,
      deleted_at: null,
      name: "b",
    });
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 3,
      dirty: false,
      data: { name: "b", version: 3 },
    });
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("a synced create becomes a clean version 1 row", async () => {
    const op = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });

    await store.completeOp(op!.seq, {
      id: "t1",
      version: 1,
      deleted_at: null,
      name: "a",
    });

    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 1,
      dirty: false,
      deleted: false,
    });
  });

  it("a synced delete leaves a tombstone", async () => {
    await seed("t1");
    const op = await store.enqueue({
      entity: "transactions",
      action: "delete",
      entityId: "t1",
    });

    await store.completeOp(op!.seq, {
      id: "t1",
      version: 2,
      deleted_at: "2026-11-19T12:00:00+00:00",
    });

    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 2,
      deleted: true,
      dirty: false,
    });
  });
});

describe("applyPull", () => {
  it("leaves a row with a queued change alone", async () => {
    await seed("t1");
    await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "mine" },
    });

    const written = await store.applyPull(
      [change("t1", 5, { name: "server" })],
      meta(),
    );

    expect(written).toBe(0);
    expect((await store.getRecord("transactions", "t1"))?.data.name).toBe(
      "mine",
    );
  });

  it("ignores an older version and never brings a deleted row back", async () => {
    await store.applyPull([change("t1", 2, { name: "x" }, true)], meta());

    await store.applyPull([change("t1", 1, { name: "old" })], meta());

    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      version: 2,
      deleted: true,
    });
    expect(await store.listRecords("transactions")).toHaveLength(0);
  });

  it("accepts the same version again (the safe cursor re-sends recent rows)", async () => {
    await seed("t1", 2, { name: "a" });

    const written = await store.applyPull(
      [change("t1", 2, { name: "a" })],
      meta(),
    );

    expect(written).toBe(1);
  });

  it("stores the cursor (never moving back), the data version and the settings", async () => {
    await store.applyPull([], {
      cursor: 20,
      dataVersion: 7,
      settings: { currency: "THB" },
      serverTime: "t",
    });
    await store.applyPull([], {
      cursor: 10,
      dataVersion: 8,
      settings: null,
      serverTime: "t",
    });

    expect(await store.cursor()).toBe(20);
    expect(await store.getMeta("dataVersion")).toBe(8);
  });
});

describe("resolving a failure", () => {
  it("useServer on a duplicate occurrence swaps the local row for the server row", async () => {
    const op = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "local-1",
      payload: { name: "a" },
    });
    await store.failOp(op!.seq, "conflict", {
      code: "duplicate_occurrence",
      serverRow: {
        id: "srv-9",
        version: 4,
        deleted_at: null,
        name: "จากอุปกรณ์อื่น",
      },
    });

    await store.resolveUseServer(op!.seq);

    expect(await store.getRecord("transactions", "local-1")).toBeUndefined();
    expect(await store.getRecord("transactions", "srv-9")).toMatchObject({
      version: 4,
      dirty: false,
    });
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("resend rebases the edit on the server version under a new op id", async () => {
    await seed("t1", 1);
    const op = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "mine" },
    });
    await store.failOp(op!.seq, "conflict", {
      code: "version_mismatch",
      serverRow: { id: "t1", version: 2, deleted_at: null, name: "server" },
    });
    const failed = (await store.failedOps())[0]!;
    expect(canResend(failed)).toBe(true);

    await store.resolveResend(op!.seq);

    const [again] = await store.nextPushBatch(10);
    expect(again).toMatchObject({ status: "pending", baseVersion: 2 });
    expect(again?.opId).not.toBe(op!.opId);
    expect((await store.getRecord("transactions", "t1"))?.data.name).toBe(
      "mine",
    );
  });

  it("resend is refused when the row was deleted on the server", async () => {
    await seed("t1");
    const op = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "mine" },
    });
    await store.failOp(op!.seq, "conflict", {
      code: "deleted_on_server",
      serverRow: { id: "t1", version: 2, deleted_at: "x" },
    });

    expect(canResend((await store.failedOps())[0]!)).toBe(false);
    await expect(store.resolveResend(op!.seq)).rejects.toThrow();
  });

  it("discard undoes an update and removes a rejected create", async () => {
    await seed("t1");
    const update = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "mine" },
    });
    await store.failOp(update!.seq, "rejected", { code: "validation" });
    await store.resolveDiscard(update!.seq);
    expect(await store.getRecord("transactions", "t1")).toMatchObject({
      dirty: false,
      data: { name: "ข้าว" },
    });

    const create = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t2",
      payload: { name: "x" },
    });
    await store.failOp(create!.seq, "rejected", { code: "validation" });
    await store.resolveDiscard(create!.seq);
    expect(await store.getRecord("transactions", "t2")).toBeUndefined();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });
});

describe("housekeeping", () => {
  it("the device id is created once", async () => {
    const first = await store.deviceId();

    expect(await store.deviceId()).toBe(first);
  });

  it("snapshots are saved and read back", async () => {
    await store.saveSnapshot("dashboard", { cash: "1.00" }, 7);

    expect(await store.getSnapshot("dashboard")).toMatchObject({
      dataVersion: 7,
      payload: { cash: "1.00" },
    });
  });

  it("clear removes everything", async () => {
    await seed("t1");
    await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { name: "x" },
    });

    await store.clear();

    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
    expect(
      await store.listRecords("transactions", { includeDeleted: true }),
    ).toHaveLength(0);
  });
});

describe("a create that may already be on the server", () => {
  it("an edit after a send attempt travels as its own operation and is not lost", async () => {
    const create = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a", amount: "10" },
    });
    await store.bumpAttempts([create!.seq]);

    const edit = await store.enqueue({
      entity: "transactions",
      action: "update",
      entityId: "t1",
      payload: { amount: "20" },
    });

    expect(edit?.seq).not.toBe(create?.seq);
    const [first] = await store.nextPushBatch(10);
    expect(first?.action).toBe("create");
    expect(first?.payload).toEqual({ name: "a", amount: "10" }); // what was sent stays exactly as it was

    await store.completeOp(first!.seq, {
      id: "t1",
      version: 1,
      deleted_at: null,
      name: "a",
      amount: "10",
    });

    const [second] = await store.nextPushBatch(10);
    expect(second).toMatchObject({
      action: "update",
      baseVersion: 1,
      payload: { amount: "20" },
    });
    expect((await store.getRecord("transactions", "t1"))?.data.amount).toBe(
      "20",
    );
  });

  it("a delete after a send attempt is kept (the server may have the row) and sent on the new version", async () => {
    const create = await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });
    await store.bumpAttempts([create!.seq]);

    const removal = await store.enqueue({
      entity: "transactions",
      action: "delete",
      entityId: "t1",
    });

    expect(removal).not.toBeNull();
    expect(await store.counts()).toEqual({ pending: 2, failed: 0 });
    expect(await store.listRecords("transactions")).toHaveLength(0); // hidden at once

    const [first] = await store.nextPushBatch(10);
    await store.completeOp(first!.seq, {
      id: "t1",
      version: 1,
      deleted_at: null,
      name: "a",
    });
    const [second] = await store.nextPushBatch(10);

    expect(second).toMatchObject({ action: "delete", baseVersion: 1 });
  });

  it("a create that was never sent can still be cancelled by a delete", async () => {
    await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "a" },
    });

    expect(
      await store.enqueue({
        entity: "transactions",
        action: "delete",
        entityId: "t1",
      }),
    ).toBeNull();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });
});
