import { describe, expect, it } from "vitest";

import {
  deserializeSaveEnvelope,
  migrateSaveEnvelope,
  serializeSaveEnvelope,
  validateSaveEnvelope,
  type SaveEnvelope,
  type SaveMigration
} from "../../../src/persistence/save-format";

const envelope: SaveEnvelope = {
  format: "strategy-of-the-times-save",
  schemaVersion: 1,
  campaignId: "campaign-2025-deu",
  savedAt: "2025-01-03T00:00:00.000Z",
  engineVersion: "0.1.0",
  rulesetVersion: "ruleset-2025-v1",
  worldBaselineVersion: "baseline-2025-v1",
  contentVersion: "content-2025-v1",
  day: 2,
  revision: 48,
  stateHash: "state-hash-48",
  payload: {
    worldState: {
      treasuryMinorUnits: 1_234_567_890_123n,
      seed: -2025n,
      rngWords: [1n, 2n, 3n, 4n]
    },
    events: [{ eventId: "event.001", day: 1 }],
    commandHistory: [{ commandId: "command.001", idempotencyKey: "key.001" }],
    actorKnowledge: [{ actorId: "country.deu", knownAtDay: 0 }]
  }
};

describe("versioned deterministic save format", () => {
  it("round-trips bigint state without converting integers to floating-point JSON numbers", () => {
    const encoded = serializeSaveEnvelope(envelope);
    const decoded = deserializeSaveEnvelope(encoded, {
      engineVersion: "0.1.0",
      rulesetVersion: "ruleset-2025-v1",
      worldBaselineVersion: "baseline-2025-v1",
      contentVersion: "content-2025-v1"
    });

    expect(decoded.payload.worldState).toEqual(envelope.payload.worldState);
    expect(encoded).toContain('"$bigint"');
    expect(decoded.revision).toBe(48);
  });

  it("rejects saves built for a different ruleset or content package", () => {
    const encoded = serializeSaveEnvelope(envelope);

    expect(() =>
      deserializeSaveEnvelope(encoded, {
        engineVersion: "0.1.0",
        rulesetVersion: "ruleset-2025-v2",
        worldBaselineVersion: "baseline-2025-v1",
        contentVersion: "content-2025-v1"
      })
    ).toThrow(/ruleset/i);

    expect(() =>
      deserializeSaveEnvelope(encoded, {
        engineVersion: "0.1.0",
        rulesetVersion: "ruleset-2025-v1",
        worldBaselineVersion: "baseline-2025-v1",
        contentVersion: "content-2025-v2"
      })
    ).toThrow(/content/i);
  });

  it("migrates schema versions with a pure ordered migration chain", () => {
    const migration: SaveMigration = {
      fromVersion: 1,
      toVersion: 2,
      migratePayload(payload) {
        return {
          ...payload,
          migrationMarker: "v2"
        };
      }
    };

    const migrated = migrateSaveEnvelope(envelope, 2, [migration]);

    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.payload.migrationMarker).toBe("v2");
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.payload).not.toHaveProperty("migrationMarker");
  });

  it("does not silently migrate when a required migration is missing", () => {
    expect(() => migrateSaveEnvelope(envelope, 3, [])).toThrow(
      /migration/i
    );
  });

  it("rejects corrupt bigint tags and malformed envelopes instead of overwriting them", () => {
    expect(() =>
      deserializeSaveEnvelope(
        '{"format":"strategy-of-the-times-save","schemaVersion":1,"payload":{"value":{"$bigint":"not-an-integer"}}}'
      )
    ).toThrow(/bigint/i);

    expect(validateSaveEnvelope({ format: "unknown", schemaVersion: 1 }).valid)
      .toBe(false);
  });

  it("validates the campaign day, revision, state hash and required ledgers", () => {
    expect(validateSaveEnvelope(envelope).valid).toBe(true);

    const invalid = {
      ...envelope,
      day: -1,
      revision: -1,
      stateHash: "",
      payload: {
        ...envelope.payload,
        events: null
      }
    };

    const report = validateSaveEnvelope(invalid);
    expect(report.valid).toBe(false);
    expect(report.errors.length).toBeGreaterThan(0);
  });
});
