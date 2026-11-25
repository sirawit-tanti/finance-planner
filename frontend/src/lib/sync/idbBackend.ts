import { openDB, type IDBPDatabase } from "idb";
import type { Backend, Tx } from "./backend";
import type { MirrorRecord, OutboxOp, Snapshot } from "./types";

const STORES = ["meta", "mirror", "outbox", "snapshots"];
const DB_VERSION = 1;

/**
 * The real IndexedDB store (via `idb`).
 *  meta      key/value (device id, cursor, ...)
 *  mirror    server rows, key [entity, id]
 *  outbox    queued changes, auto-increment key `seq`
 *  snapshots dashboard / forecast shown while offline
 * Inside a transaction callback, only await Tx calls: any other await (a fetch, a timer)
 * would let IndexedDB close the transaction.
 */
export class IdbBackend implements Backend {
  private readonly db: IDBPDatabase;

  private constructor(db: IDBPDatabase) {
    this.db = db;
  }

  static async open(name: string): Promise<IdbBackend> {
    const db = await openDB(name, DB_VERSION, {
      upgrade(database) {
        database.createObjectStore("meta");
        const mirror = database.createObjectStore("mirror", {
          keyPath: ["entity", "id"],
        });
        mirror.createIndex("by_entity", "entity");
        database.createObjectStore("outbox", {
          keyPath: "seq",
          autoIncrement: true,
        });
        database.createObjectStore("snapshots");
      },
    });

    return new IdbBackend(db);
  }

  async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const t = this.db.transaction(STORES, "readwrite");
    const done = t.done;
    const tx: Tx = {
      getRecord: async (entity, id) =>
        (await t.objectStore("mirror").get([entity, id])) as
          | MirrorRecord
          | undefined,
      putRecord: async (record) => {
        await t.objectStore("mirror").put(record);
      },
      deleteRecord: async (entity, id) => {
        await t.objectStore("mirror").delete([entity, id]);
      },
      listRecords: async (entity) =>
        (await t
          .objectStore("mirror")
          .index("by_entity")
          .getAll(entity)) as MirrorRecord[],
      listOps: async () =>
        (await t.objectStore("outbox").getAll()) as OutboxOp[],
      addOp: async (op) => Number(await t.objectStore("outbox").add(op)),
      putOp: async (op) => {
        await t.objectStore("outbox").put(op);
      },
      deleteOp: async (seq) => {
        await t.objectStore("outbox").delete(seq);
      },
      getMeta: async (key) =>
        t.objectStore("meta").get(key) as Promise<unknown>,
      setMeta: async (key, value) => {
        await t.objectStore("meta").put(value, key);
      },
      getSnapshot: async (key) =>
        (await t.objectStore("snapshots").get(key)) as Snapshot | undefined,
      putSnapshot: async (key, snapshot) => {
        await t.objectStore("snapshots").put(snapshot, key);
      },
    };

    try {
      const result = await fn(tx);
      await done;

      return result;
    } catch (error) {
      done.catch(() => undefined); // the abort below rejects `done`; that is expected
      try {
        t.abort();
      } catch {
        // already finished
      }
      throw error;
    }
  }

  async clear(): Promise<void> {
    const t = this.db.transaction(STORES, "readwrite");
    for (const name of STORES) await t.objectStore(name).clear();
    await t.done;
  }

  close(): void {
    this.db.close();
  }
}
