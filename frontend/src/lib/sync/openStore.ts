import { IdbBackend } from "./idbBackend";
import { newId } from "./id";
import { LocalStore } from "./localStore";
import { MemoryBackend } from "./memoryBackend";

export type OpenStore = (
  userId: string,
) => Promise<{ store: LocalStore; persistent: boolean }>;

/** One database per user. If IndexedDB is unavailable (some private modes) fall back to memory and say so. */
export const openDefaultStore: OpenStore = async (userId) => {
  try {
    if (typeof indexedDB === "undefined")
      throw new Error("IndexedDB is not available");
    const backend = await IdbBackend.open(`finance-planner:${userId}`);

    return { store: new LocalStore(backend, newId), persistent: true };
  } catch {
    return {
      store: new LocalStore(new MemoryBackend(), newId),
      persistent: false,
    };
  }
};
