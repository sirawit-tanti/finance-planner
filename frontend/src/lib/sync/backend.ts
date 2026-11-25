import type { MirrorRecord, NewOp, OutboxOp, Snapshot } from "./types";

/** Everything LocalStore needs from a storage engine, valid only inside one transaction. */
export interface Tx {
  getRecord(entity: string, id: string): Promise<MirrorRecord | undefined>;
  putRecord(record: MirrorRecord): Promise<void>;
  deleteRecord(entity: string, id: string): Promise<void>;
  listRecords(entity: string): Promise<MirrorRecord[]>;
  /** ordered by seq (the order the user made the changes) */
  listOps(): Promise<OutboxOp[]>;
  addOp(op: NewOp): Promise<number>;
  putOp(op: OutboxOp): Promise<void>;
  deleteOp(seq: number): Promise<void>;
  getMeta(key: string): Promise<unknown>;
  setMeta(key: string, value: unknown): Promise<void>;
  getSnapshot(key: string): Promise<Snapshot | undefined>;
  putSnapshot(key: string, snapshot: Snapshot): Promise<void>;
}

export interface Backend {
  /** All-or-nothing: if `fn` throws, none of its writes are kept. */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  clear(): Promise<void>;
  close(): void;
}
