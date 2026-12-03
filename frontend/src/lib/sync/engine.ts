import { LocalStore, type EnqueueInput } from "./localStore";
import type { SyncApi } from "./syncApi";
import type { OutboxOp, WireOp } from "./types";

const PUSH_BATCH = 100;
const MAX_PUSH_ROUNDS = 50;
const PULL_LIMIT = 500;
const MAX_PULL_PAGES = 200;

export interface SyncRun {
  /** increases for every run worth telling the user about (drives the toast) */
  id: number;
  applied: number;
  failed: number;
  error: string | null;
}

export interface SyncState {
  status: "idle" | "syncing" | "error";
  /** changes waiting to be sent */
  pending: number;
  /** changes the server refused (need the user) */
  failed: number;
  lastSyncAt: string | null;
  lastError: string | null;
  lastRun: SyncRun | null;
  /** false when IndexedDB was unavailable and the in-memory fallback is used */
  persistent: boolean;
  tick: number;
}

export const IDLE_STATE: SyncState = {
  status: "idle",
  pending: 0,
  failed: 0,
  lastSyncAt: null,
  lastError: null,
  lastRun: null,
  persistent: true,
  tick: 0,
};

export interface EngineDeps {
  store: LocalStore;
  api: SyncApi;
  isOnline: () => boolean;
  newId: () => string;
  persistent?: boolean;
  /** start a sync right after a local change (default true) */
  syncOnEnqueue?: boolean;
  /** e.g. ask the service worker for a Background Sync */
  onEnqueue?: () => void;
}

export type ResolveAction = "useServer" | "resend" | "discard";

function toWire(op: OutboxOp): WireOp {
  const wire: WireOp = {
    op_id: op.opId,
    entity: op.entity,
    entity_id: op.entityId,
    action: op.action,
  };
  if (op.baseVersion !== null) wire.base_version = op.baseVersion;
  if (op.action !== "delete") wire.payload = op.payload;

  return wire;
}

/**
 * Push, then pull. Safe to call as often as you like: one run at a time, and a call that
 * arrives mid-run makes exactly one more run afterwards.
 */
export class SyncEngine {
  readonly store: LocalStore;
  private readonly api: SyncApi;
  private readonly isOnline: () => boolean;
  private readonly newId: () => string;
  private readonly syncOnEnqueue: boolean;
  private readonly onEnqueue: (() => void) | undefined;

  private state: SyncState;
  private readonly listeners = new Set<() => void>();
  private running: Promise<void> | null = null;
  private rerun = false;
  private disposed = false;
  private runId = 0;

  constructor(deps: EngineDeps) {
    this.store = deps.store;
    this.api = deps.api;
    this.isOnline = deps.isOnline;
    this.newId = deps.newId;
    this.syncOnEnqueue = deps.syncOnEnqueue ?? true;
    this.onEnqueue = deps.onEnqueue;
    this.state = { ...IDLE_STATE, persistent: deps.persistent ?? true };
  }

  // ---------------- state (for useSyncExternalStore) ----------------

  getState(): SyncState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<SyncState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    for (const listener of [...this.listeners]) listener();
  }

  async init(): Promise<void> {
    await this.refreshCounts();
  }

  private async refreshCounts(): Promise<void> {
    const counts = await this.store.counts();
    if (
      counts.pending !== this.state.pending ||
      counts.failed !== this.state.failed
    )
      this.setState(counts);
  }

  // ---------------- local changes ----------------

  async enqueue(input: EnqueueInput): Promise<OutboxOp | null> {
    const op = await this.store.enqueue(input);
    await this.refreshCounts();
    this.setState({ tick: this.state.tick + 1 });
    if (op !== null) this.onEnqueue?.();
    if (op !== null && this.syncOnEnqueue) this.requestSync();

    return op;
  }

  listFailed(): Promise<OutboxOp[]> {
    return this.store.failedOps();
  }

  async resolve(seq: number, action: ResolveAction): Promise<void> {
    if (action === "useServer") await this.store.resolveUseServer(seq);
    else if (action === "resend") await this.store.resolveResend(seq);
    else await this.store.resolveDiscard(seq);

    await this.refreshCounts();
    this.setState({ tick: this.state.tick + 1 });
    if (action === "resend") this.requestSync();
  }

  /** Signing out: forget everything held for this user on this device. */
  async wipe(): Promise<void> {
    await this.store.clear();
    await this.refreshCounts();
    this.setState({ tick: this.state.tick + 1 });
  }

  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
    this.store.close();
  }

  // ---------------- syncing ----------------

  /** Fire and forget (triggers). Does nothing while offline. */
  requestSync(): void {
    if (!this.isOnline()) return;
    void this.syncNow();
  }

  /** Never rejects: a failure is reported through the state. */
  syncNow(): Promise<void> {
    if (this.running !== null) {
      this.rerun = true;

      return this.running;
    }
    this.running = this.runLoop().finally(() => {
      this.running = null;
    });

    return this.running;
  }

  private async runLoop(): Promise<void> {
    do {
      this.rerun = false;
      await this.runOnce();
    } while (this.rerun && !this.disposed);
  }

  private async runOnce(): Promise<void> {
    if (this.disposed || !this.isOnline()) return;

    const wasError = this.state.status === "error";
    this.setState({ status: "syncing" });

    try {
      const pushed = await this.pushAll();
      await this.pullAll();
      const counts = await this.store.counts();
      const worthTelling = pushed.applied > 0 || pushed.failed > 0;

      this.setState({
        ...counts,
        status: "idle",
        tick: this.state.tick + 1,
        lastSyncAt: new Date().toISOString(),
        lastError: null,
        lastRun: worthTelling
          ? {
              id: ++this.runId,
              applied: pushed.applied,
              failed: pushed.failed,
              error: null,
            }
          : this.state.lastRun,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "ซิงค์ไม่สำเร็จ";
      await this.refreshCounts().catch(() => undefined);
      this.setState({
        status: "error",
        tick: this.state.tick + 1,
        lastError: message,
        // Tell the user once when it starts failing, not on every retry.
        lastRun: wasError
          ? this.state.lastRun
          : { id: ++this.runId, applied: 0, failed: 0, error: message },
      });
    }
  }

  private async pushAll(): Promise<{ applied: number; failed: number }> {
    const deviceId = await this.store.deviceId();
    let applied = 0;
    let failed = 0;

    for (let round = 0; round < MAX_PUSH_ROUNDS; round++) {
      const batch = await this.store.nextPushBatch(PUSH_BATCH);
      if (batch.length === 0) break;

      // From here on the server may see these operations (and its answer may be lost): count the attempt
      // BEFORE sending, so a change made while the request is in flight is never folded into a sent create.
      await this.store.bumpAttempts(batch.map((op) => op.seq));
      const results = await this.api.push(deviceId, batch.map(toWire));

      const byOpId = new Map(results.map((r) => [r.op_id, r]));
      let progressed = false;

      for (const op of batch) {
        const result = byOpId.get(op.opId);
        if (result === undefined) continue;

        if (result.status === "applied") {
          await this.store.completeOp(op.seq, result.server_row ?? null);
          applied++;
          progressed = true;
        } else if (result.code === "blocked") {
          // The server remembers this op id as "blocked": retry under a fresh one.
          await this.store.requeueOp(op.seq, this.newId());
        } else {
          await this.store.failOp(op.seq, result.status, {
            code: result.code,
            message: result.message,
            errors: result.errors,
            serverRow: result.server_row ?? null,
          });
          failed++;
          progressed = true;
        }
      }

      if (!progressed) break;
    }

    return { applied, failed };
  }

  private async pullAll(): Promise<void> {
    let cursor = await this.store.cursor();

    for (let page = 0; page < MAX_PULL_PAGES; page++) {
      const result = await this.api.pull(cursor, PULL_LIMIT);
      await this.store.applyPull(result.changes, {
        cursor: result.next_cursor,
        dataVersion: result.data_version,
        settings: result.settings ?? null,
        serverTime: result.server_time,
      });
      cursor = Math.max(cursor, result.next_cursor);
      if (!result.has_more) return;
    }
  }
}
