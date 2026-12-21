import { describe, expect, it } from "vitest";

import {
  allocatePopulationByLargestRemainder,
  createProvinceSubdivision,
  deriveChildProvinceId,
  evaluateSubdivisionNeed,
  validateProvinceSubdivision,
  type ProvinceDefinition,
  type ProvinceSubdivisionChild,
  type ProvinceSubdivisionRecipe
} from "../../../src/simulation/domain/province-definition";
import { toCountryId, toProvinceId } from "../../../src/simulation/domain/ids";

const countryId = toCountryId("country.deu");
const parentId = toProvinceId("province.deu.admin2.001");

const parent: ProvinceDefinition = {
  id: parentId,
  countryId,
  displayName: "Synthetic Parent",
  sourceLineage: {
    sourceId: "geo-fixture",
    sourceVersion: "fixture-v1",
    sourceFeatureId: "DEU-ADM2-001",
    sourceLayer: "ADM2",
    transformationVersion: "source-normalize-v1"
  },
  geometry: {
    type: "Polygon",
    coordinates: [[
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0]
    ]]
  },
  areaSquareKm: 100,
  population: {
    value: 10_001,
    dataClass: "estimate",
    sourceLineageIds: ["population:fixture-001"]
  },
  economy: {
    grossOutputMinorUnits: 9_000_000n,
    dataClass: "estimate",
    sourceLineageIds: ["economy:fixture-001"]
  }
};

const childGeometry = (west: number, east: number) => ({
  type: "Polygon" as const,
  coordinates: [[
    [west, 0],
    [east, 0],
    [east, 10],
    [west, 10],
    [west, 0]
  ]] as const
});

const children: readonly ProvinceSubdivisionChild[] = [
  {
    childKey: "west",
    geometry: childGeometry(0, 6),
    areaSquareKm: 60,
    populationWeight: 6_000
  },
  {
    childKey: "east",
    geometry: childGeometry(6, 10),
    areaSquareKm: 40,
    populationWeight: 4_000
  }
];

const recipe: ProvinceSubdivisionRecipe = {
  recipeId: "fixture.deu.admin2.001.split-v1",
  algorithmId: "manual-canonical-cut-v1",
  parentProvinceId: parentId,
  splitReason: {
    type: "distinct-settlement-clusters",
    evidenceReference: "fixture:settlement-clusters:001"
  },
  children
};

describe("deterministic game province subdivision", () => {
  it("reconciles child area to the source parent within an explicit tolerance", () => {
    const report = validateProvinceSubdivision(parent, recipe, {
      areaToleranceSquareKm: 0.001,
      populationTolerancePersons: 0
    });

    expect(report.valid).toBe(true);
    expect(report.areaDifferenceSquareKm).toBeCloseTo(0, 6);
  });

  it("allocates integer population exactly using deterministic largest remainders", () => {
    const allocation = allocatePopulationByLargestRemainder(
      10_001,
      [
        { childKey: "west", weight: 6_000 },
        { childKey: "east", weight: 4_000 }
      ]
    );

    expect(allocation.reduce((sum, item) => sum + item.population, 0)).toBe(
      10_001
    );
    expect(allocation).toEqual([
      { childKey: "west", population: 6_001 },
      { childKey: "east", population: 4_000 }
    ]);
  });

  it("derives the same child province IDs from the same parent and recipe", () => {
    const first = children.map((child) =>
      deriveChildProvinceId(parentId, recipe.recipeId, child.childKey)
    );
    const second = children.map((child) =>
      deriveChildProvinceId(parentId, recipe.recipeId, child.childKey)
    );

    expect(first).toEqual(second);
    expect(new Set(first).size).toBe(children.length);
    expect(first[0]).toBe(
      deriveChildProvinceId(parentId, recipe.recipeId, "west")
    );
  });

  it("preserves integer economic totals when creating children", () => {
    const parentWithRemainder: ProvinceDefinition = {
      ...parent,
      economy: {
        ...parent.economy,
        grossOutputMinorUnits: 9_000_001n
      }
    };
    const childProvinces = createProvinceSubdivision(
      parentWithRemainder,
      recipe,
      {
        areaToleranceSquareKm: 0.001,
        populationTolerancePersons: 0
      }
    );

    expect(
      childProvinces.reduce(
        (sum, child) => sum + (child.economy.grossOutputMinorUnits ?? 0n),
        0n
      )
    ).toBe(parentWithRemainder.economy.grossOutputMinorUnits);
    expect(childProvinces.map((child) => child.id)).toEqual([
      deriveChildProvinceId(parentId, recipe.recipeId, "west"),
      deriveChildProvinceId(parentId, recipe.recipeId, "east")
    ]);
  });

  it("does not force a split solely because a strategic site exists", () => {
    expect(
      evaluateSubdivisionNeed({
        parentAreaSquareKm: 1_000,
        maximumGameplayAreaSquareKm: 5_000,
        distinctSettlementClusters: 1,
        independentContestableRegions: 1,
        majorNaturalBarriers: 0,
        strategicSiteCount: 12
      }).shouldSplit
    ).toBe(false);

    expect(
      evaluateSubdivisionNeed({
        parentAreaSquareKm: 1_000,
        maximumGameplayAreaSquareKm: 5_000,
        distinctSettlementClusters: 3,
        independentContestableRegions: 1,
        majorNaturalBarriers: 0,
        strategicSiteCount: 0
      }).shouldSplit
    ).toBe(true);
  });

  it("rejects child area and population totals outside the declared reconciliation tolerances", () => {
    const invalidRecipe: ProvinceSubdivisionRecipe = {
      ...recipe,
      children: children.map((child, index) => ({
        ...child,
        areaSquareKm: index === 0 ? 50 : 40
      }))
    };

    const report = validateProvinceSubdivision(parent, invalidRecipe, {
      areaToleranceSquareKm: 0.001,
      populationTolerancePersons: 0
    });

    expect(report.valid).toBe(false);
    expect(report.errors.map((error) => error.code)).toContain(
      "child-area-does-not-reconcile"
    );
  });
});
