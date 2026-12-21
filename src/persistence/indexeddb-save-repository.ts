import {
  deserializeSaveEnvelope,
  serializeSaveEnvelope,
  SaveFormatError,
  type SaveCompatibility,
  type SaveEnvelope
} from "./save-format";

const DATABASE_VERSION = 1;
export const CAMPAIGN_SAVE_OBJECT_STORE = "campaignSaves";

interface StoredSaveRecord {
  readonly campaignId: string;
  readonly revision: number;
  readonly savedAt: string;
  readonly envelopeJson: string;
}

export interface IndexedDbSaveRepositoryOptions {
  readonly databaseName?: string;
  readonly indexedDBFactory?: IDBFactory;
}

export interface SaveSummary {
  readonly campaignId: string;
  readonly revision: number;
  readonly savedAt: string;
}

export class SaveConflictError extends Error {
  readonly campaignId: string;
  readonly expectedPreviousRevision: number | null;
  readonly actualRevision: number | null;

  constructor(
    campaignId: string,
    expectedPreviousRevision: number | null,
    actualRevision: number | null
  ) {
    super(
      `Save revision conflict for ${campaignId}: expected previous revision ${expectedPreviousRevision}, actual ${actualRevision}.`
    );
    this.name = "SaveConflictError";
    this.campaignId = campaignId;
    this.expectedPreviousRevision = expectedPreviousRevision;
    this.actualRevision = actualRevision;
  }
}

function databaseError(message: string, error: DOMException | null): Error {
  return new Error(
    error ? `${message}: ${error.name}: ${error.message}` : message
  );
}

/**
 * Local IndexedDB save repository.
 *
 * The simulation engine remains independent from IndexedDB. Callers pass a
 * complete serialized SaveEnvelope only after a committed engine revision.
 */
export class IndexedDbSaveRepository {
  private readonly databaseName: string;
  private readonly indexedDBFactory: IDBFactory;
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(options: IndexedDbSaveRepositoryOptions = {}) {
    const indexedDBFactory = options.indexedDBFactory ?? globalThis.indexedDB;
    if (!indexedDBFactory) {
      throw new Error("IndexedDB is unavailable in this runtime.");
    }

    this.indexedDBFactory = indexedDBFactory;
    this.databaseName = options.databaseName ?? "strategy-of-the-times-saves";
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) return this.databasePromise;

    this.databasePromise = new Promise((resolve, reject) => {
      const request = this.indexedDBFactory.open(
        this.databaseName,
        DATABASE_VERSION
      );

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(CAMPAIGN_SAVE_OBJECT_STORE)) {
          const store = database.createObjectStore(
            CAMPAIGN_SAVE_OBJECT_STORE,
            { keyPath: "campaignId" }
          );
          store.createIndex("savedAt", "savedAt", { unique: false });
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => {
        this.databasePromise = null;
        reject(databaseError("Could not open campaign save database", request.error));
      };
      request.onblocked = () => {
        this.databasePromise = null;
        reject(new Error("Campaign save database upgrade is blocked by another tab."));
      };
    });

    return this.databasePromise;
  }

  async load(
    campaignId: string,
    compatibility?: SaveCompatibility
  ): Promise<SaveEnvelope | null> {
    if (typeof campaignId !== "string" || campaignId.trim().length === 0) {
      throw new TypeError("campaignId must be a non-empty string.");
    }

    const database = await this.openDatabase();
    const record = await new Promise<StoredSaveRecord | undefined>(
      (resolve, reject) => {
        const transaction = database.transaction(
          CAMPAIGN_SAVE_OBJECT_STORE,
          "readonly"
        );
        const request = transaction
          .objectStore(CAMPAIGN_SAVE_OBJECT_STORE)
          .get(campaignId);

        let result: StoredSaveRecord | undefined;
        request.onsuccess = () => {
          result = request.result as StoredSaveRecord | undefined;
        };
        request.onerror = () => {
          reject(databaseError("Could not read campaign save", request.error));
        };
        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => {
          reject(databaseError("Campaign save read transaction failed", transaction.error));
        };
        transaction.onabort = () => {
          reject(databaseError("Campaign save read transaction aborted", transaction.error));
        };
      }
    );

    if (!record) return null;

    const envelope = deserializeSaveEnvelope(record.envelopeJson, compatibility);
    if (
      envelope.campaignId !== record.campaignId ||
      envelope.revision !== record.revision ||
      envelope.savedAt !== record.savedAt
    ) {
      throw new SaveFormatError(
        "Stored save metadata does not match the serialized save envelope."
      );
    }

    return envelope;
  }

  async save(
    envelope: SaveEnvelope,
    expectedPreviousRevision: number | null
  ): Promise<SaveSummary> {
    if (
      expectedPreviousRevision !== null &&
      (!Number.isSafeInteger(expectedPreviousRevision) ||
        expectedPreviousRevision < 0)
    ) {
      throw new RangeError("expectedPreviousRevision must be null or a non-negative integer.");
    }

    const envelopeJson = serializeSaveEnvelope(envelope);
    const record: StoredSaveRecord = Object.freeze({
      campaignId: envelope.campaignId,
      revision: envelope.revision,
      savedAt: envelope.savedAt,
      envelopeJson
    });

    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(
        CAMPAIGN_SAVE_OBJECT_STORE,
        "readwrite"
      );
      const store = transaction.objectStore(CAMPAIGN_SAVE_OBJECT_STORE);
      const getRequest = store.get(envelope.campaignId);
      let transactionFailure: Error | null = null;

      const abortWith = (error: Error): void => {
        transactionFailure = error;
        try {
          transaction.abort();
        } catch {
          reject(error);
        }
      };

      getRequest.onsuccess = () => {
        const existing = getRequest.result as StoredSaveRecord | undefined;
        let actualRevision: number | null = null;

        if (existing) {
          let existingEnvelope: SaveEnvelope;
          try {
            // A corrupt or unsupported existing save is never silently replaced.
            existingEnvelope = deserializeSaveEnvelope(existing.envelopeJson);
          } catch (error) {
            abortWith(
              error instanceof SaveFormatError
                ? error
                : new SaveFormatError(
                    `Existing save is corrupt and was not overwritten: ${error instanceof Error ? error.message : String(error)}`
                  )
            );
            return;
          }

          if (
            existingEnvelope.campaignId !== existing.campaignId ||
            existingEnvelope.revision !== existing.revision ||
            existingEnvelope.savedAt !== existing.savedAt
          ) {
            abortWith(
              new SaveFormatError(
                "Existing save metadata does not match its stored envelope."
              )
            );
            return;
          }

          actualRevision = existingEnvelope.revision;
        }

        if (actualRevision !== expectedPreviousRevision) {
          abortWith(
            new SaveConflictError(
              envelope.campaignId,
              expectedPreviousRevision,
              actualRevision
            )
          );
          return;
        }

        if (
          actualRevision !== null &&
          envelope.revision <= actualRevision
        ) {
          abortWith(
            new SaveConflictError(
              envelope.campaignId,
              actualRevision,
              actualRevision
            )
          );
          return;
        }

        store.put(record);
      };

      getRequest.onerror = () => {
        abortWith(
          databaseError("Could not check the current save revision", getRequest.error)
        );
      };

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        if (transactionFailure) return;
        reject(
          databaseError("Campaign save transaction failed", transaction.error)
        );
      };
      transaction.onabort = () => {
        reject(
          transactionFailure ??
            databaseError("Campaign save transaction aborted", transaction.error)
        );
      };
    });

    return Object.freeze({
      campaignId: record.campaignId,
      revision: record.revision,
      savedAt: record.savedAt
    });
  }

  async list(): Promise<readonly SaveSummary[]> {
    const database = await this.openDatabase();
    const records = await new Promise<readonly StoredSaveRecord[]>(
      (resolve, reject) => {
        const transaction = database.transaction(
          CAMPAIGN_SAVE_OBJECT_STORE,
          "readonly"
        );
        const request = transaction
          .objectStore(CAMPAIGN_SAVE_OBJECT_STORE)
          .getAll();

        let result: readonly StoredSaveRecord[] = [];
        request.onsuccess = () => {
          result = request.result as StoredSaveRecord[];
        };
        request.onerror = () => {
          reject(databaseError("Could not list campaign saves", request.error));
        };
        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => {
          reject(databaseError("Campaign save list transaction failed", transaction.error));
        };
        transaction.onabort = () => {
          reject(databaseError("Campaign save list transaction aborted", transaction.error));
        };
      }
    );

    const summaries = records.map((record) => {
      if (
        typeof record.campaignId !== "string" ||
        !Number.isSafeInteger(record.revision) ||
        record.revision < 0 ||
        typeof record.savedAt !== "string"
      ) {
        throw new SaveFormatError("Stored campaign save metadata is invalid.");
      }

      return Object.freeze({
        campaignId: record.campaignId,
        revision: record.revision,
        savedAt: record.savedAt
      });
    });

    return Object.freeze(
      summaries.sort((left, right) =>
        left.savedAt < right.savedAt ? 1 : left.savedAt > right.savedAt ? -1 : 0
      )
    );
  }

  async close(): Promise<void> {
    const databasePromise = this.databasePromise;
    this.databasePromise = null;
    if (!databasePromise) return;

    const database = await databasePromise;
    database.close();
  }
}
