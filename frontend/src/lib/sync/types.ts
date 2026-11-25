/** The only entities a client may WRITE while offline (everything else is pulled, never pushed). */
export const WRITABLE_ENTITIES = [
  "transactions",
  "credit_card_payments",
  "savings_contributions",
] as const;
export type WritableEntity = (typeof WRITABLE_ENTITIES)[number];

export type OpAction = "create" | "update" | "delete";

/** A server row as JSON: money is a string, dates are Y-m-d. */
export type Row = Record<string, unknown>;

/** One row of the local mirror. `dirty` = a local change is waiting in the outbox. version 0 = never synced. */
export interface MirrorRecord {
  entity: string;
  id: string;
  version: number;
  deleted: boolean;
  dirty: boolean;
  data: Row;
}

export type FailedStatus = "conflict" | "rejected";
export type OpStatus = "pending" | FailedStatus;

export interface OpResult {
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
  /** the server's current row (conflicts). For a duplicate occurrence its id differs from the local one. */
  serverRow?: Row | null;
}

/** One queued change. opId is generated once and reused on every retry: that is what makes a retry safe. */
export interface OutboxOp {
  seq: number;
  opId: string;
  entity: WritableEntity;
  entityId: string;
  action: OpAction;
  baseVersion: number | null;
  payload: Row;
  /** the row as it was before this change (to undo it when the user discards it) */
  previous: MirrorRecord | null;
  status: OpStatus;
  attempts: number;
  createdAt: string;
  result?: OpResult;
}

export type NewOp = Omit<OutboxOp, "seq">;

export interface Snapshot {
  savedAt: string;
  dataVersion: number | null;
  payload: unknown;
}

/** Wire format of POST /api/sync/push (snake_case, as the server expects). */
export interface WireOp {
  op_id: string;
  entity: WritableEntity;
  entity_id: string;
  action: OpAction;
  base_version?: number;
  payload?: Row;
}

export interface PushResult {
  op_id: string;
  entity: string;
  entity_id: string;
  action: string;
  status: "applied" | "conflict" | "rejected";
  server_row?: Row | null;
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
  replayed?: boolean;
}

export interface PullChange {
  entity: string;
  id: string;
  version: number;
  server_seq: number;
  deleted: boolean;
  data: Row;
}

export interface PullPage {
  changes: PullChange[];
  next_cursor: number;
  has_more: boolean;
  data_version: number;
  settings: Row | null;
  server_time: string;
}
