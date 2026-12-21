import type { GameState } from "../engine/model";

const DATABASE_NAME = "strategy-of-the-times";
const DATABASE_VERSION = 1;
const STORE_NAME = "campaigns";

export interface StoredCampaign {
  id: string;
  schemaVersion: 1;
  savedAt: string;
  state: GameState;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is unavailable in this browser."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open campaign storage."));
    request.onblocked = () => reject(new Error("Campaign storage upgrade is blocked by another tab."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function completeTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction was aborted."));
  });
}

function createSaveId(campaignId: string): string {
  const token = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${campaignId}-${token}`;
}

export async function saveCampaign(
  state: GameState
): Promise<{ id: string; savedAt: string }> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const record: StoredCampaign = {
      id: createSaveId(state.id),
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      state
    };
    const completion = completeTransaction(transaction);
    await requestResult(transaction.objectStore(STORE_NAME).put(record));
    await completion;
    return { id: record.id, savedAt: record.savedAt };
  } finally {
    database.close();
  }
}

export async function loadCampaign(id: string): Promise<GameState | null> {
  const database = await openDatabase();
  try {
    const record = await requestResult<StoredCampaign | undefined>(
      database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(id)
    );
    if (!record) return null;
    if (record.schemaVersion !== 1 || record.state.schemaVersion !== 1) {
      throw new Error("This save uses an unsupported campaign schema version.");
    }
    return record.state;
  } finally {
    database.close();
  }
}

export async function listCampaignSaves(): Promise<StoredCampaign[]> {
  const database = await openDatabase();
  try {
    const records = await requestResult<StoredCampaign[]>(
      database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll()
    );
    return records.sort((left, right) => right.savedAt.localeCompare(left.savedAt));
  } finally {
    database.close();
  }
}

export async function deleteCampaignSave(id: string): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const completion = completeTransaction(transaction);
    transaction.objectStore(STORE_NAME).delete(id);
    await completion;
  } finally {
    database.close();
  }
}
