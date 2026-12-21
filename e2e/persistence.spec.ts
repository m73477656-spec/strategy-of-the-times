import { expect, test } from "@playwright/test";

const compatibility = {
  engineVersion: "0.1.0",
  rulesetVersion: "ruleset-2025-v1",
  worldBaselineVersion: "baseline-2025-v1",
  contentVersion: "content-2025-v1"
};

function createEnvelope(revision: number) {
  return {
    format: "strategy-of-the-times-save",
    schemaVersion: 1,
    campaignId: "campaign-indexeddb",
    savedAt: "2025-01-03T00:00:00.000Z",
    ...compatibility,
    day: revision,
    revision,
    stateHash: `state-hash-${revision}`,
    payload: {
      worldState: {
        treasuryMinorUnits: 9_007_199_254_741_009n,
        seed: -2025n,
        rngWords: [1n, 2n, 3n, 4n]
      },
      events: [],
      commandHistory: [],
      actorKnowledge: []
    }
  };
}

async function openDatabase(name: string) {
  return await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

test("IndexedDB repository round-trips BigInt save data", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async ({ dbName, expected }) => {
    const moduleUrl = new URL(
      "/src/persistence/indexeddb-save-repository.ts",
      location.origin
    ).href;
    const { IndexedDbSaveRepository } = await import(moduleUrl);
    const repository = new IndexedDbSaveRepository({ databaseName: dbName });
    const envelope = {
      format: "strategy-of-the-times-save",
      schemaVersion: 1,
      campaignId: "campaign-indexeddb",
      savedAt: "2025-01-03T00:00:00.000Z",
      engineVersion: "0.1.0",
      rulesetVersion: "ruleset-2025-v1",
      worldBaselineVersion: "baseline-2025-v1",
      contentVersion: "content-2025-v1",
      day: 1,
      revision: 1,
      stateHash: "state-hash-1",
      payload: {
        worldState: {
          treasuryMinorUnits: 9_007_199_254_741_009n,
          seed: -2025n,
          rngWords: [1n, 2n, 3n, 4n]
        },
        events: [],
        commandHistory: [],
        actorKnowledge: []
      }
    };
    await repository.save(envelope, null);
    const loaded = await repository.load("campaign-indexeddb", expected);
    const summaries = await repository.list();
    await repository.close();

    return {
      revision: loaded?.revision,
      treasury: (
        loaded?.payload.worldState.treasuryMinorUnits as bigint
      ).toString(),
      seed: (loaded?.payload.worldState.seed as bigint).toString(),
      summaryCount: summaries.length
    };
  }, {
    dbName: `strategy-save-${Date.now()}-roundtrip`,
    expected: compatibility
  });

  expect(result).toEqual({
    revision: 1,
    treasury: "9007199254741009",
    seed: "-2025",
    summaryCount: 1
  });
});

test("repository enforces optimistic revisions and does not overwrite corrupt records", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async ({ dbName }) => {
    const moduleUrl = new URL(
      "/src/persistence/indexeddb-save-repository.ts",
      location.origin
    ).href;
    const { IndexedDbSaveRepository } = await import(moduleUrl);
    const repository = new IndexedDbSaveRepository({ databaseName: dbName });

    const makeEnvelope = (revision: number) => ({
      format: "strategy-of-the-times-save",
      schemaVersion: 1,
      campaignId: "campaign-indexeddb",
      savedAt: "2025-01-03T00:00:00.000Z",
      engineVersion: "0.1.0",
      rulesetVersion: "ruleset-2025-v1",
      worldBaselineVersion: "baseline-2025-v1",
      contentVersion: "content-2025-v1",
      day: revision,
      revision,
      stateHash: `state-hash-${revision}`,
      payload: {
        worldState: { treasuryMinorUnits: BigInt(revision) },
        events: [],
        commandHistory: [],
        actorKnowledge: []
      }
    });

    await repository.save(makeEnvelope(1), null);
    let revisionConflict = false;
    try {
      await repository.save(makeEnvelope(2), 0);
    } catch (error) {
      revisionConflict = (error as Error).name === "SaveConflictError";
    }

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("campaignSaves", "readwrite");
      transaction.objectStore("campaignSaves").put({
        campaignId: "campaign-indexeddb",
        revision: 1,
        savedAt: "2025-01-03T00:00:00.000Z",
        envelopeJson: "{ definitely-not-json"
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();

    let corruptSaveProtected = false;
    try {
      await repository.save(makeEnvelope(2), 1);
    } catch (error) {
      corruptSaveProtected = (error as Error).name === "SaveFormatError";
    }

    const verificationDb = await openDatabase(dbName);
    const rawEnvelope = await new Promise<string>((resolve, reject) => {
      const request = verificationDb
        .transaction("campaignSaves", "readonly")
        .objectStore("campaignSaves")
        .get("campaign-indexeddb");
      request.onsuccess = () => resolve(request.result.envelopeJson);
      request.onerror = () => reject(request.error);
    });
    verificationDb.close();
    await repository.close();

    return {
      revisionConflict,
      corruptSaveProtected,
      rawEnvelope
    };
  }, { dbName: `strategy-save-${Date.now()}-integrity` });

  expect(result.revisionConflict).toBe(true);
  expect(result.corruptSaveProtected).toBe(true);
  expect(result.rawEnvelope).toBe("{ definitely-not-json");
});
