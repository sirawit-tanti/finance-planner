import { describe, expect, it } from "vitest";
import { NetworkError } from "../api/errors";
import { SyncEngine } from "./engine";
import { LocalStore } from "./localStore";
import { MemoryBackend } from "./memoryBackend";
import type { SyncApi } from "./syncApi";
import type { PullPage, PushResult, Row, WireOp } from "./types";

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ServerRow {
  version: number;
  deleted: boolean;
  seq: number;
  data: Row;
}

/** A small stand-in for the Laravel sync endpoints: versions, tombstones, and one stored answer per op id. */
class FakeServer implements SyncApi {
  rows = new Map<string, ServerRow>();
  private results = new Map<string, PushResult>();
  private seq = 0;
  dropNextResponse = false;
  replays = 0;

  async push(_deviceId: string, ops: WireOp[]): Promise<PushResult[]> {
    const out: PushResult[] = [];
    for (const op of ops) {
      const stored = this.results.get(op.op_id);
      if (stored) {
        this.replays++;
        out.push({ ...stored, replayed: true });
        continue;
      }
      const result = this.apply(op);
      this.results.set(op.op_id, result);
      out.push(result);
    }
    if (this.dropNextResponse) {
      // The server did the work but the answer never arrived: the client must retry the SAME op ids.
      this.dropNextResponse = false;
      throw new NetworkError();
    }

    return out;
  }

  async pull(cursor: number): Promise<PullPage> {
    const changes = [...this.rows.entries()]
      .filter(([, row]) => row.seq > cursor)
      .sort((a, b) => a[1].seq - b[1].seq)
      .map(([id, row]) => ({
        entity: "transactions",
        id,
        version: row.version,
        server_seq: row.seq,
        deleted: row.deleted,
        data: this.snapshot(id),
      }));

    return {
      changes,
      next_cursor: Math.max(cursor, ...changes.map((c) => c.server_seq)),
      has_more: false,
      data_version: 0,
      settings: null,
      server_time: "t",
    };
  }

  snapshot(id: string): Row {
    const row = this.rows.get(id)!;

    return {
      ...row.data,
      id,
      version: row.version,
      deleted_at: row.deleted ? "2026-11-19T00:00:00+00:00" : null,
    };
  }

  private apply(op: WireOp): PushResult {
    const head = {
      op_id: op.op_id,
      entity: op.entity,
      entity_id: op.entity_id,
      action: op.action,
    };
    const row = this.rows.get(op.entity_id);

    if (op.action === "create") {
      if (!row)
        this.rows.set(op.entity_id, {
          version: 1,
          deleted: false,
          seq: ++this.seq,
          data: { ...(op.payload ?? {}) },
        });

      return {
        ...head,
        status: "applied",
        server_row: this.snapshot(op.entity_id),
      };
    }
    if (!row) return { ...head, status: "rejected", code: "not_found" };
    if (row.deleted) {
      return op.action === "delete"
        ? {
            ...head,
            status: "applied",
            server_row: this.snapshot(op.entity_id),
          }
        : {
            ...head,
            status: "conflict",
            code: "deleted_on_server",
            server_row: this.snapshot(op.entity_id),
          };
    }
    if (op.base_version !== row.version) {
      return {
        ...head,
        status: "conflict",
        code: "version_mismatch",
        server_row: this.snapshot(op.entity_id),
      };
    }

    row.version++;
    row.seq = ++this.seq;
    if (op.action === "update")
      row.data = { ...row.data, ...(op.payload ?? {}) };
    else row.deleted = true;

    return {
      ...head,
      status: "applied",
      server_row: this.snapshot(op.entity_id),
    };
  }
}

describe("offline sync model test", () => {
  it("after any sequence of local changes, syncs and dropped connections, device and server agree", async () => {
    let totalReplays = 0;

    for (let seed = 1; seed <= 25; seed++) {
      const rnd = mulberry32(seed);
      const server = new FakeServer();
      let counter = 0;
      const newId = (): string => `s${seed}-${++counter}`;
      const store = new LocalStore(new MemoryBackend(), newId);
      const engine = new SyncEngine({
        store,
        api: server,
        isOnline: () => true,
        newId,
        syncOnEnqueue: false,
      });
      const alive = new Map<string, Row>(); // what the user believes exists, and with which values

      for (let step = 0; step < 60; step++) {
        const ids = [...alive.keys()];
        const roll = rnd();

        if (ids.length === 0 || roll < 0.35) {
          const id = `t${seed}-${step}`;
          const payload: Row = { name: `row ${step}`, n: step };
          alive.set(id, payload);
          await engine.enqueue({
            entity: "transactions",
            action: "create",
            entityId: id,
            payload,
          });
        } else if (roll < 0.75) {
          const id = ids[Math.floor(rnd() * ids.length)]!;
          const payload: Row = { n: step };
          alive.set(id, { ...alive.get(id)!, ...payload });
          await engine.enqueue({
            entity: "transactions",
            action: "update",
            entityId: id,
            payload,
          });
        } else {
          const id = ids[Math.floor(rnd() * ids.length)]!;
          alive.delete(id);
          await engine.enqueue({
            entity: "transactions",
            action: "delete",
            entityId: id,
          });
        }

        if (rnd() < 0.3) {
          server.dropNextResponse = rnd() < 0.4;
          await engine.syncNow();
        }
      }

      // Let everything settle (a dropped answer is retried by the next run).
      server.dropNextResponse = false;
      for (let i = 0; i < 10; i++) {
        await engine.syncNow();
        if (
          engine.getState().pending === 0 &&
          engine.getState().status === "idle"
        )
          break;
      }

      const context = `seed ${seed}`;
      expect(await store.counts(), context).toEqual({ pending: 0, failed: 0 });

      const visible = await store.listRecords("transactions");
      const serverAlive = [...server.rows.entries()]
        .filter(([, row]) => !row.deleted)
        .map(([id]) => id);
      expect(visible.map((r) => r.id).sort(), context).toEqual(
        [...alive.keys()].sort(),
      );
      expect(serverAlive.sort(), context).toEqual([...alive.keys()].sort());

      for (const record of visible) {
        const expected = alive.get(record.id)!;
        expect(record.dirty, context).toBe(false);
        expect(record.version, context).toBe(
          server.rows.get(record.id)!.version,
        );
        expect(record.data.name, `${context} ${record.id}`).toBe(expected.name);
        expect(record.data.n, `${context} ${record.id}`).toBe(expected.n);
      }
      totalReplays += server.replays;
    }

    // The scenario really did lose answers and retry them (otherwise this test proves nothing).
    expect(totalReplays).toBeGreaterThan(0);
  });
});
