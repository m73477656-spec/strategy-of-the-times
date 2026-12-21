import { describe, expect, it } from "vitest";

import sourceManifest from "../../../data/sources/manifest.json";
import {
  evaluateActorKnowledgeEligibility,
  evaluateWorldBaselineEligibility,
  getActorEligibleSourceRecords,
  validateSourceManifest,
  validateSourceRecord,
  type SourceRecord
} from "../../../src/data/provenance/source-record";

const actorA = "country.deu";
const actorB = "country.usa";

function validPublicSource(overrides: Partial<SourceRecord> = {}): SourceRecord {
  return {
    sourceId: "fixture.population.2025",
    publisher: "Fixture Publisher",
    title: "Retrospective population series",
    sourceVersion: "fixture-v1",
    releaseId: "release-2026-01",
    retrievedAt: "2026-02-01T00:00:00.000Z",
    publishedAt: "2026-02-01T00:00:00.000Z",
    validAt: "2025-01-01T00:00:00.000Z",
    observationPeriod: {
      start: "2024-01-01T00:00:00.000Z",
      end: "2025-01-01T00:00:00.000Z"
    },
    dataClass: "verified",
    accessClass: "public",
    license: {
      licenseId: "CC-BY-4.0",
      status: "approved",
      commercialUse: true,
      redistribution: true,
      attributionRequired: true
    },
    sha256: "a".repeat(64),
    transformationVersion: "normalizer-v1",
    lineageIds: ["source:population:root"],
    ingestionStatus: "approved",
    permittedUses: ["world-baseline", "actor-knowledge"],
    ...overrides
  };
}

describe("source provenance and licence gate", () => {
  it("allows later-published retrospective evidence in World Baseline but not initial Actor Knowledge", () => {
    const source = validPublicSource();

    expect(evaluateWorldBaselineEligibility(source)).toMatchObject({
      eligible: true,
      reasons: []
    });
    expect(
      evaluateActorKnowledgeEligibility(source, actorA, 0)
    ).toMatchObject({
      eligible: false,
      reasons: expect.arrayContaining(["not-public-by-actor-as-of"])
    });
  });

  it("rejects active source records that have no licence or SHA-256 checksum", () => {
    const missingLicense = validPublicSource({
      sourceId: "fixture.missing-license",
      license: {
        licenseId: "",
        status: "approved",
        commercialUse: true,
        redistribution: true,
        attributionRequired: true
      }
    });
    const missingChecksum = validPublicSource({
      sourceId: "fixture.missing-checksum",
      sha256: null
    });

    expect(validateSourceRecord(missingLicense).valid).toBe(false);
    expect(validateSourceRecord(missingChecksum).valid).toBe(false);
  });

  it("keeps verified, estimate and gameplay data classes distinct", () => {
    const verified = validPublicSource({ dataClass: "verified" });
    const estimate = validPublicSource({
      sourceId: "fixture.estimate",
      dataClass: "estimate"
    });
    const gameplay = validPublicSource({
      sourceId: "fixture.gameplay",
      dataClass: "gameplay",
      permittedUses: ["ruleset"]
    });

    expect(validateSourceRecord(verified).record?.dataClass).toBe("verified");
    expect(validateSourceRecord(estimate).record?.dataClass).toBe("estimate");
    expect(validateSourceRecord(gameplay).record?.dataClass).toBe("gameplay");
    expect(evaluateWorldBaselineEligibility(gameplay).eligible).toBe(false);
  });

  it("preserves complete source lineage through normalization", () => {
    const source = validPublicSource({
      lineageIds: ["raw:table:7", "transform:normalize-v1", "fixture:population:root"]
    });

    const validation = validateSourceRecord(source);

    expect(validation.valid).toBe(true);
    expect(validation.record?.lineageIds).toEqual([
      "raw:table:7",
      "transform:normalize-v1",
      "fixture:population:root"
    ]);
  });

  it("requires actor-scoped knownAt and acquisition evidence for private sources", () => {
    const privateSource = validPublicSource({
      sourceId: "fixture.private-intelligence",
      accessClass: "private",
      permittedUses: ["actor-knowledge"],
      actorAccess: []
    });

    expect(validateSourceRecord(privateSource)).toMatchObject({
      valid: false,
      errors: expect.arrayContaining(["private-source-missing-actor-access"])
    });
  });

  it("does not leak private source evidence from one actor to another", () => {
    const privateSource = validPublicSource({
      sourceId: "fixture.private-deployment",
      accessClass: "private",
      permittedUses: ["actor-knowledge"],
      actorAccess: [
        {
          actorId: actorA,
          knownAtDay: 0,
          acquisitionEventId: "event.intel.received.001"
        }
      ]
    });

    expect(getActorEligibleSourceRecords([privateSource], actorA, 0)).toHaveLength(1);
    expect(getActorEligibleSourceRecords([privateSource], actorB, 0)).toHaveLength(0);
    expect(evaluateActorKnowledgeEligibility(privateSource, actorB, 0).eligible).toBe(false);
  });

  it("keeps unlicensed or unchecksummed geographic candidates blocked from ingestion", () => {
    const report = validateSourceManifest(sourceManifest);

    expect(report).toMatchObject({
      status: "valid-candidate",
      approvedForIngestionCount: 0
    });
    expect(report.blockedIngestionCount).toBeGreaterThan(0);
  });
});
