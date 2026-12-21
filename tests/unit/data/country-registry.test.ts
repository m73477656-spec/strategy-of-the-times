import { describe, expect, it } from "vitest";

import candidateRoster from "../../../src/data/manifests/campaign-2025.json";
import territoryManifest from "../../../src/data/manifests/territorial-entities-2025.json";
import {
  assertCountryRosterActivationApproved,
  createCountryRegistry,
  getRecognitionStatus,
  validateCountryRoster,
  validateTerritorialEntity,
  type RecognitionRecord,
  type TerritorialEntityDefinition
} from "../../../src/simulation/domain/country-definition";
import { toCountryId, toTerritoryId } from "../../../src/simulation/domain/ids";

describe("candidate 2025 country and territorial registry", () => {
  it("contains exactly 196 proposed playable actors without claiming approval", () => {
    const report = validateCountryRoster(candidateRoster, territoryManifest);

    expect(report).toMatchObject({
      status: "valid-candidate",
      approvalStatus: "proposed",
      playableActorCount: 196,
      unApprovedForProduction: true
    });
    expect(candidateRoster.playableCountries).toHaveLength(196);
  });

  it("uses stable internal CountryId as the primary key and ISO only as a cross-reference", () => {
    const registry = createCountryRegistry(candidateRoster, territoryManifest);
    const germanyId = toCountryId("country.deu");

    expect(registry.countryById.get(germanyId)?.displayName).toBe("Germany");
    expect(registry.countryIdByIsoAlpha3.get("DEU")).toBe(germanyId);
    expect(registry.countryById.has("DEU" as never)).toBe(false);
    expect(registry.countryById.has(germanyId)).toBe(true);
  });

  it("does not require every territorial entity to have a playable country actor", () => {
    const specialTerritory: TerritorialEntityDefinition = {
      id: toTerritoryId("territory.western-sahara"),
      displayName: "Western Sahara",
      entityType: "non-self-governing-territory",
      status: "disputed-or-dependent",
      geometryStatus: "not-imported",
      sourceDocument: "docs/game-design/country-roster-196.md",
      sourceSection: "Mandatory special-entity treatment"
    };

    const validation = validateTerritorialEntity(specialTerritory);
    expect(validation.valid).toBe(true);
    expect(validation.playableCountryId).toBeUndefined();

    const registry = createCountryRegistry(
      candidateRoster,
      {
        ...territoryManifest,
        territories: [...territoryManifest.territories, specialTerritory]
      }
    );

    expect(registry.territoryById.has(specialTerritory.id)).toBe(true);
    expect(registry.countryById.has("country.esh" as never)).toBe(false);
  });

  it("stores recognition directionally rather than as one global recognition flag", () => {
    const recognitions: RecognitionRecord[] = [
      {
        recognizingActorId: toCountryId("country.deu"),
        recognizedActorId: toCountryId("country.kos"),
        status: "recognized",
        asOf: "2025-01-01T00:00:00.000Z",
        sourceDocument: "fixture:bilateral-position"
      }
    ];
    const registry = createCountryRegistry(
      candidateRoster,
      territoryManifest,
      recognitions
    );

    expect(
      getRecognitionStatus(
        registry,
        toCountryId("country.deu"),
        toCountryId("country.kos")
      )
    ).toBe("recognized");
    expect(
      getRecognitionStatus(
        registry,
        toCountryId("country.kos"),
        toCountryId("country.deu")
      )
    ).toBe("no-record");
  });

  it("rejects production activation until an approval record matches the manifest", () => {
    expect(() => assertCountryRosterActivationApproved(candidateRoster)).toThrow(
      /approval/i
    );

    expect(() =>
      assertCountryRosterActivationApproved(candidateRoster, {
        manifestVersion: candidateRoster.manifestVersion,
        approvedBy: "owner",
        approvedAt: "2025-01-01T00:00:00.000Z",
        decisionRecord: "decision-001",
        rosterChecksum: "sha256:wrong"
      })
    ).toThrow(/checksum/i);
  });

  it("rejects a territory record that has no stable ID or source lineage", () => {
    const validation = validateTerritorialEntity({
      id: "",
      displayName: "Unknown",
      entityType: "other",
      status: "unresolved",
      geometryStatus: "not-imported",
      sourceDocument: "",
      sourceSection: ""
    } as TerritorialEntityDefinition);

    expect(validation.valid).toBe(false);
    expect(validation.errors.length).toBeGreaterThan(0);
  });
});
