import type { Backend, Tx } from "./backend";
import type { MirrorRecord, NewOp, OutboxOp, Snapshot } from "./types";

interface State {
  records: Map<string, MirrorRecord>;
  ops: Map<number, OutboxOp>;
  meta: Map<string, unknown>;
  snapshots: Map<string, Snapshot>;
  nextSeq: number;
}

// Stored values are plain JSON, so a JSON round trip gives the same isolation IndexedDB's structured clone does.
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function emptyState(): State {
  return {
    records: new Map(),
    ops: new Map(),
    meta: new Map(),
    snapshots: new Map(),
    nextSeq: 1,
  };
}

function copyState(state: State): State {
  return {
    records: new Map(
      [...state.records].map(([k, v]) => [k, clone(v)] as const),
    ),
    ops: new Map([...state.ops].map(([k, v]) => [k, clone(v)] as const)),
    meta: new Map([...state.meta].map(([k, v]) => [k, clone(v)] as const)),
    snapshots: new Map(
      [...state.snapshots].map(([k, v]) => [k, clone(v)] as const),
    ),
    nextSeq: state.nextSeq,
  };
}

const recordKey = (entity: string, id: string): string =>
  `${entity}\u0000${id}`;

/**
 * Used by tests and as the fallback when IndexedDB is unavailable (nothing survives a reload).
 * Transactions run one at a time and roll back on error, like the real thing.
 */
export class MemoryBackend implements Backend {
  private state: State = emptyState();
  private chain: Promise<unknown> = Promise.resolve();

  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const run = this.chain.then(() => this.execute(fn));
    this.chain = run.catch(() => undefined);

    return run;
  }

  clear(): Promise<void> {
    return this.transaction(async () => {
      this.state = emptyState();
    });
  }

  close(): void {
    // nothing to release
  }

  private async execute<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const backup = copyState(this.state);
    try {
      return await fn(this.makeTx());
    } catch (error) {
      this.state = backup;
      throw error;
    }
  }

  private makeTx(): Tx {
    return {
      getRecord: async (entity, id) => {
        const found = this.state.records.get(recordKey(entity, id));

        return found === undefined ? undefined : clone(found);
      },
      putRecord: async (record) => {
        this.state.records.set(
          recordKey(record.entity, record.id),
          clone(record),
        );
      },
      deleteRecord: async (entity, id) => {
        this.state.records.delete(recordKey(entity, id));
      },
      listRecords: async (entity) =>
        [...this.state.records.values()]
          .filter((r) => r.entity === entity)
          .map((r) => clone(r)),
      listOps: async () =>
        [...this.state.ops.values()]
          .sort((a, b) => a.seq - b.seq)
          .map((o) => clone(o)),
      addOp: async (op: NewOp) => {
        const seq = this.state.nextSeq++;
        this.state.ops.set(seq, clone({ ...op, seq }));

        return seq;
      },
      putOp: async (op) => {
        this.state.ops.set(op.seq, clone(op));
      },
      deleteOp: async (seq) => {
        this.state.ops.delete(seq);
      },
      getMeta: async (key) => {
        const found = this.state.meta.get(key);

        return found === undefined ? undefined : clone(found);
      },
      setMeta: async (key, value) => {
        this.state.meta.set(key, clone(value));
      },
      getSnapshot: async (key) => {
        const found = this.state.snapshots.get(key);

        return found === undefined ? undefined : clone(found);
      },
      putSnapshot: async (key, snapshot) => {
        this.state.snapshots.set(key, clone(snapshot));
      },
    };
  }
}
