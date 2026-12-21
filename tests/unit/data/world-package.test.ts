import { describe, expect, it } from "vitest";

import countryManifest from "../../../src/data/manifests/campaign-2025.json";
import territoryManifest from "../../../src/data/manifests/territorial-entities-2025.json";
import sourceManifest from "../../../data/sources/manifest.json";
import worldPackageManifest from "../../../data/packages/campaign-2025/manifest.json";
import {
  assertWorldPackageProductionReady,
  calculateWorldPackageFingerprint,
  validateWorldPackage,
  type WorldPackageManifest
} from "../../../src/data/world-package/validate-package";

const candidateManifest = worldPackageManifest as unknown as WorldPackageManifest;

describe("reproducible 2025 world package", () => {
  it("validates the candidate package references without claiming production readiness", () => {
    const report = validateWorldPackage(
      candidateManifest,
      countryManifest,
      territoryManifest,
      sourceManifest
    );

    expect(report).toMatchObject({
      status: "valid-candidate",
      productionReady: false,
      playableCountryCount: 196,
      geometryArtifactCount: 0,
      approvedSourceCount: 0
    });
    expect(report.blockingReasons.length).toBeGreaterThan(0);
  });

  it("rejects a package that references a different roster checksum", () => {
    const mismatched: WorldPackageManifest = {
      ...candidateManifest,
      countryRoster: {
        ...candidateManifest.countryRoster,
        rosterChecksum: "fnv1a64:0000000000000000"
      }
    };

    const report = validateWorldPackage(
      mismatched,
      countryManifest,
      territoryManifest,
      sourceManifest
    );

    expect(report.status).toBe("invalid");
    expect(report.errors).toContain("country-roster-checksum-mismatch");
  });

  it("rejects geometry artifacts whose source records are still blocked", () => {
    const invalidPackage: WorldPackageManifest = {
      ...candidateManifest,
      geometry: {
        status: "validated",
        artifactCount: 1,
        featureCount: 1,
        vertexCount: 4,
        artifacts: [
          {
            artifactId: "geometry.fixture",
            sourceId: "geoboundaries.gbopen.gb70",
            sourceFileSha256: "a".repeat(64),
            artifactPath: "geometry/adm2.geojson",
            artifactSha256: "b".repeat(64),
            transformationVersion: "geometry-normalize-v1",
            featureCount: 1,
            vertexCount: 4
          }
        ]
      }
    };

    const report = validateWorldPackage(
      invalidPackage,
      countryManifest,
      territoryManifest,
      sourceManifest
    );

    expect(report.status).toBe("invalid");
    expect(report.errors).toContain("geometry-source-not-approved");
  });

  it("requires the package fingerprint and explicit owner decision for production", () => {
    expect(() =>
      assertWorldPackageProductionReady(
        candidateManifest,
        countryManifest,
        territoryManifest,
        sourceManifest
      )
    ).toThrow(/production/i);

    const fingerprint = calculateWorldPackageFingerprint(
      candidateManifest
    );

    expect(fingerprint).toMatch(/^fnv1a64:[0-9a-f]{16}$/);
  });

  it("binds each submanifest to its exact repository path", () => {
    const mismatched: WorldPackageManifest = {
      ...candidateManifest,
      territorialRegistry: {
        ...candidateManifest.territorialRegistry,
        manifestPath: "data/unrelated/territorial-entities.json"
      }
    };

    const report = validateWorldPackage(
      mismatched,
      countryManifest,
      territoryManifest,
      sourceManifest
    );

    expect(report.status).toBe("invalid");
    expect(report.errors).toContain("territorial-registry-path-mismatch");
  });

  it("computes a stable package fingerprint independent of object key insertion order", () => {
    const reordered = {
      geometry: candidateManifest.geometry,
      sourceManifest: candidateManifest.sourceManifest,
      territorialRegistry: candidateManifest.territorialRegistry,
      countryRoster: candidateManifest.countryRoster,
      approvalRequired: candidateManifest.approvalRequired,
      approvalStatus: candidateManifest.approvalStatus,
      campaignEpoch: candidateManifest.campaignEpoch,
      packageId: candidateManifest.packageId,
      manifestVersion: candidateManifest.manifestVersion,
      note: candidateManifest.note,
      packageFingerprint: candidateManifest.packageFingerprint
    } as WorldPackageManifest;

    expect(calculateWorldPackageFingerprint(reordered)).toBe(
      calculateWorldPackageFingerprint(candidateManifest)
    );
  });

  it("keeps artifact counts, feature counts and source lineage explicit", () => {
    const report = validateWorldPackage(
      candidateManifest,
      countryManifest,
      territoryManifest,
      sourceManifest
    );

    expect(report).toMatchObject({
      geometryArtifactCount: 0,
      geometryFeatureCount: 0,
      geometryVertexCount: 0,
      approvedSourceCount: 0
    });
  });
});
