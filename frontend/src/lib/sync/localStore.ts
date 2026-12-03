import type { Backend, Tx } from "./backend";
import type {
  FailedStatus,
  MirrorRecord,
  NewOp,
  OpAction,
  OpResult,
  OutboxOp,
  PullChange,
  Row,
  Snapshot,
  WritableEntity,
} from "./types";

const META_DEVICE = "deviceId";
const META_CURSOR = "cursor";
const META_DATA_VERSION = "dataVersion";
const META_SETTINGS = "settings";
const META_SERVER_TIME = "serverTime";

export interface EnqueueInput {
  entity: WritableEntity;
  action: OpAction;
  entityId: string;
  /** The FULL writable form, same fields as the REST request (the server validates each op on its own). */
  payload?: Row;
}

export interface PullMeta {
  cursor: number;
  dataVersion: number;
  settings: Row | null;
  serverTime: string;
}

/** Only a version clash can be re-sent: the user's edit can be rebased on the server's newer version. */
export function canResend(op: OutboxOp): boolean {
  return (
    op.status === "conflict" &&
    op.result?.code === "version_mismatch" &&
    op.result.serverRow != null
  );
}

function versionOf(row: Row): number {
  return typeof row.version === "number" ? row.version : 0;
}

function isDeletedRow(row: Row): boolean {
  return row.deleted_at != null;
}

/**
 * All the offline rules in one place, independent of where the bytes are stored.
 *  - every change is applied to the mirror at once (the UI never waits) and queued in the outbox
 *  - a row with a queued change is `dirty`: a pull never overwrites it
 *  - tombstones stay in the mirror so a re-delivered older row cannot bring a deleted row back
 */
export class LocalStore {
  private readonly backend: Backend;
  private readonly newId: () => string;
  private readonly now: () => Date;

  constructor(
    backend: Backend,
    newId: () => string,
    now: () => Date = () => new Date(),
  ) {
    this.backend = backend;
    this.newId = newId;
    this.now = now;
  }

  // ---------------- meta ----------------

  deviceId(): Promise<string> {
    return this.backend.transaction(async (tx) => {
      const existing = await tx.getMeta(META_DEVICE);
      if (typeof existing === "string") return existing;

      const id = this.newId();
      await tx.setMeta(META_DEVICE, id);

      return id;
    });
  }

  cursor(): Promise<number> {
    return this.backend.transaction(async (tx) => {
      const value = await tx.getMeta(META_CURSOR);

      return typeof value === "number" ? value : 0;
    });
  }

  getMeta(key: string): Promise<unknown> {
    return this.backend.transaction((tx) => tx.getMeta(key));
  }

  // ---------------- reading the mirror ----------------

  getRecord(entity: string, id: string): Promise<MirrorRecord | undefined> {
    return this.backend.transaction((tx) => tx.getRecord(entity, id));
  }

  /** Rows of one entity. Deleted rows (tombstones) are hidden unless asked for. */
  listRecords(
    entity: string,
    options: { includeDeleted?: boolean } = {},
  ): Promise<MirrorRecord[]> {
    return this.backend.transaction(async (tx) => {
      const records = await tx.listRecords(entity);

      return options.includeDeleted
        ? records
        : records.filter((r) => !r.deleted);
    });
  }

  getSnapshot(key: string): Promise<Snapshot | undefined> {
    return this.backend.transaction((tx) => tx.getSnapshot(key));
  }

  saveSnapshot(
    key: string,
    payload: unknown,
    dataVersion: number | null,
  ): Promise<void> {
    return this.backend.transaction((tx) =>
      tx.putSnapshot(key, {
        savedAt: this.now().toISOString(),
        dataVersion,
        payload,
      }),
    );
  }

  // ---------------- outbox ----------------

  counts(): Promise<{ pending: number; failed: number }> {
    return this.backend.transaction(async (tx) => {
      const ops = await tx.listOps();
      const pending = ops.filter((o) => o.status === "pending").length;

      return { pending, failed: ops.length - pending };
    });
  }

  failedOps(): Promise<OutboxOp[]> {
    return this.backend.transaction(async (tx) =>
      (await tx.listOps()).filter((o) => o.status !== "pending"),
    );
  }

  /**
   * Records a local change: mirror updated now, op queued. Returns the queued op
   * (null when the change cancelled a never-synced create, so nothing needs sending).
   */
  enqueue(input: EnqueueInput): Promise<OutboxOp | null> {
    const { entity, action, entityId } = input;
    const payload: Row = input.payload ?? {};

    return this.backend.transaction(async (tx) => {
      const existing = await tx.getRecord(entity, entityId);
      const ops = (await tx.listOps()).filter(
        (o) => o.entity === entity && o.entityId === entityId,
      );

      if (ops.some((o) => o.status !== "pending")) {
        throw new Error("รายการนี้มีความขัดแย้งที่ต้องจัดการก่อนแก้ไข");
      }
      const pendingCreate = ops.find((o) => o.action === "create");

      if (action === "create") {
        if (existing) throw new Error("รหัสรายการนี้มีอยู่แล้ว");
        await tx.putRecord({
          entity,
          id: entityId,
          version: 0,
          deleted: false,
          dirty: true,
          data: { ...payload, id: entityId },
        });

        return this.append(tx, {
          entity,
          entityId,
          action,
          baseVersion: null,
          payload,
          previous: null,
        });
      }

      if (!existing || existing.deleted)
        throw new Error("ไม่พบรายการที่ต้องการแก้ไข");

      if (pendingCreate && pendingCreate.attempts === 0) {
        // The server has never seen this row: fold the edit into the create, or drop the create altogether.
        if (action === "update") {
          const updated: OutboxOp = {
            ...pendingCreate,
            payload: { ...pendingCreate.payload, ...payload },
          };
          await tx.putOp(updated);
          await tx.putRecord({
            ...existing,
            data: { ...existing.data, ...payload },
          });

          return updated;
        }
        for (const op of ops) await tx.deleteOp(op.seq);
        await tx.deleteRecord(entity, entityId);

        return null;
      }

      const baseVersion = existing.version > 0 ? existing.version : null;
      if (action === "update") {
        await tx.putRecord({
          ...existing,
          dirty: true,
          data: { ...existing.data, ...payload },
        });
      } else {
        await tx.putRecord({ ...existing, dirty: true, deleted: true });
      }

      return this.append(tx, {
        entity,
        entityId,
        action,
        baseVersion,
        payload: action === "delete" ? {} : payload,
        previous: existing,
      });
    });
  }

  /**
   * The next ops to send, oldest first: at most ONE op per record (a second op needs the
   * version the server returns for the first), and none for a record with an unresolved failure.
   */
  nextPushBatch(limit: number): Promise<OutboxOp[]> {
    return this.backend.transaction(async (tx) => {
      const ops = await tx.listOps();
      const key = (op: OutboxOp): string => `${op.entity}:${op.entityId}`;
      const blocked = new Set(
        ops.filter((o) => o.status !== "pending").map(key),
      );
      const taken = new Set<string>();
      const batch: OutboxOp[] = [];

      for (const op of ops) {
        if (
          op.status !== "pending" ||
          blocked.has(key(op)) ||
          taken.has(key(op))
        )
          continue;
        taken.add(key(op));
        batch.push(op);
        if (batch.length >= limit) break;
      }

      return batch;
    });
  }

  /** The server applied the op: drop it, and move the record (and any later op on it) onto the new version. */
  completeOp(seq: number, serverRow: Row | null): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const ops = await tx.listOps();
      const op = ops.find((o) => o.seq === seq);
      if (!op) return;

      await tx.deleteOp(seq);
      const later = ops.filter(
        (o) =>
          o.seq !== seq && o.entity === op.entity && o.entityId === op.entityId,
      );
      const version =
        serverRow !== null && typeof serverRow.version === "number"
          ? serverRow.version
          : null;
      if (version !== null) {
        for (const o of later) {
          if (o.action !== "create")
            await tx.putOp({ ...o, baseVersion: version });
        }
      }

      const record = await tx.getRecord(op.entity, op.entityId);
      if (later.length > 0) {
        // The user has edited again since: keep their newer data, only move the version.
        if (record && version !== null)
          await tx.putRecord({ ...record, version });

        return;
      }
      if (serverRow !== null) {
        await tx.putRecord({
          entity: op.entity,
          id: op.entityId,
          version: version ?? record?.version ?? 0,
          deleted: isDeletedRow(serverRow),
          dirty: false,
          data: serverRow,
        });
      } else if (record) {
        await tx.putRecord({
          ...record,
          dirty: false,
          deleted: op.action === "delete" ? true : record.deleted,
        });
      }
    });
  }

  /** The server refused the op: park it for the user. The record stays as the user left it. */
  failOp(seq: number, status: FailedStatus, result: OpResult): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const op = (await tx.listOps()).find((o) => o.seq === seq);
      if (op)
        await tx.putOp({ ...op, status, result, attempts: op.attempts + 1 });
    });
  }

  /** "blocked" by an earlier failure in the same batch: send again later under a NEW op id. */
  requeueOp(seq: number, newOpId: string): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const op = (await tx.listOps()).find((o) => o.seq === seq);
      if (op)
        await tx.putOp({ ...op, opId: newOpId, attempts: op.attempts + 1 });
    });
  }

  bumpAttempts(seqs: number[]): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const wanted = new Set(seqs);
      for (const op of await tx.listOps()) {
        if (wanted.has(op.seq))
          await tx.putOp({ ...op, attempts: op.attempts + 1 });
      }
    });
  }

  // ---------------- pulling ----------------

  /**
   * Stores a page of server changes. A row with a queued local change is left alone (the push
   * decides), and a row older than the one we hold is ignored (the safe cursor re-sends recent rows).
   * Returns how many rows were written.
   */
  applyPull(changes: PullChange[], meta: PullMeta): Promise<number> {
    return this.backend.transaction(async (tx) => {
      let written = 0;
      for (const change of changes) {
        const existing = await tx.getRecord(change.entity, change.id);
        if (existing?.dirty) continue;
        if (existing && existing.version > change.version) continue;

        await tx.putRecord({
          entity: change.entity,
          id: change.id,
          version: change.version,
          deleted: change.deleted,
          dirty: false,
          data: change.data,
        });
        written++;
      }

      const previous = await tx.getMeta(META_CURSOR);
      await tx.setMeta(
        META_CURSOR,
        Math.max(typeof previous === "number" ? previous : 0, meta.cursor),
      );
      await tx.setMeta(META_DATA_VERSION, meta.dataVersion);
      await tx.setMeta(META_SETTINGS, meta.settings);
      await tx.setMeta(META_SERVER_TIME, meta.serverTime);

      return written;
    });
  }

  // ---------------- resolving a failed op ----------------

  /** Take the server's version and drop every queued change on that record. */
  resolveUseServer(seq: number): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const ops = await tx.listOps();
      const op = ops.find((o) => o.seq === seq);
      if (!op) return;

      await this.dropRecordOps(tx, ops, op);
      const serverRow = op.result?.serverRow ?? null;
      if (serverRow !== null && typeof serverRow.id === "string") {
        // For a duplicate occurrence the server's row has another id than the local one.
        if (serverRow.id !== op.entityId)
          await tx.deleteRecord(op.entity, op.entityId);
        await tx.putRecord({
          entity: op.entity,
          id: serverRow.id,
          version: versionOf(serverRow),
          deleted: isDeletedRow(serverRow),
          dirty: false,
          data: serverRow,
        });
      } else {
        await this.revert(tx, op);
      }
    });
  }

  /** Re-send the user's edit on top of the server's newer version (version clashes only). */
  resolveResend(seq: number): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const op = (await tx.listOps()).find((o) => o.seq === seq);
      if (!op) return;
      if (!canResend(op))
        throw new Error("การแก้ไขนี้ส่งใหม่ไม่ได้ ให้ใช้ข้อมูลของ Server แทน");

      const version = versionOf(op.result?.serverRow ?? {});
      await tx.putOp({
        ...op,
        status: "pending",
        opId: this.newId(),
        baseVersion: version,
        result: undefined,
      });

      const record = await tx.getRecord(op.entity, op.entityId);
      if (record) await tx.putRecord({ ...record, version });
    });
  }

  /** Throw the user's change away: undo it in the mirror and drop every queued change on that record. */
  resolveDiscard(seq: number): Promise<void> {
    return this.backend.transaction(async (tx) => {
      const ops = await tx.listOps();
      const op = ops.find((o) => o.seq === seq);
      if (!op) return;

      await this.dropRecordOps(tx, ops, op);
      await this.revert(tx, op);
    });
  }

  // ---------------- housekeeping ----------------

  clear(): Promise<void> {
    return this.backend.clear();
  }

  close(): void {
    this.backend.close();
  }

  private async append(
    tx: Tx,
    base: Pick<
      NewOp,
      "entity" | "entityId" | "action" | "baseVersion" | "payload" | "previous"
    >,
  ): Promise<OutboxOp> {
    const draft: NewOp = {
      ...base,
      opId: this.newId(),
      status: "pending",
      attempts: 0,
      createdAt: this.now().toISOString(),
    };
    const seq = await tx.addOp(draft);

    return { ...draft, seq };
  }

  private async dropRecordOps(
    tx: Tx,
    ops: OutboxOp[],
    op: OutboxOp,
  ): Promise<void> {
    for (const o of ops) {
      if (o.entity === op.entity && o.entityId === op.entityId)
        await tx.deleteOp(o.seq);
    }
  }

  private async revert(tx: Tx, op: OutboxOp): Promise<void> {
    if (op.previous !== null) {
      await tx.putRecord(op.previous);
    } else {
      await tx.deleteRecord(op.entity, op.entityId);
    }
  }
}
