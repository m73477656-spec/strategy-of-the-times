import {
  toProvinceId,
  type CountryId,
  type ProvinceId
} from "./ids";
import {
  validateGeometry,
  type GeoGeometry
} from "../../map/geometry/validate-geometry";

export type ProvinceDataClass = "verified" | "estimate" | "gameplay" | "unknown";

export interface ProvinceSourceLineage {
  readonly sourceId: string;
  readonly sourceVersion: string;
  readonly sourceFeatureId: string;
  readonly sourceLayer: string;
  readonly transformationVersion: string;
}

export interface ProvincePopulation {
  readonly value: number | null;
  readonly dataClass: ProvinceDataClass;
  readonly sourceLineageIds: readonly string[];
}

export interface ProvinceEconomy {
  readonly grossOutputMinorUnits: bigint | null;
  readonly dataClass: ProvinceDataClass;
  readonly sourceLineageIds: readonly string[];
}

export interface ProvinceDefinition {
  readonly id: ProvinceId;
  readonly countryId: CountryId;
  readonly displayName: string;
  readonly parentProvinceId?: ProvinceId;
  readonly sourceLineage: ProvinceSourceLineage;
  readonly geometry: GeoGeometry;
  /** Precomputed canonical geodesic area from the GIS build. */
  readonly areaSquareKm: number;
  readonly population: ProvincePopulation;
  readonly economy: ProvinceEconomy;
}

export interface ProvinceSubdivisionChild {
  readonly childKey: string;
  readonly geometry: GeoGeometry;
  /** Geodesic area from the same canonical GIS build as the parent. */
  readonly areaSquareKm: number;
  /** Integer weights in basis points; recipe children must total exactly 10,000. */
  readonly populationWeight: number;
}

export interface ProvinceSubdivisionRecipe {
  readonly recipeId: string;
  readonly algorithmId: string;
  readonly parentProvinceId: ProvinceId;
  readonly splitReason: {
    readonly type:
      | "large-area"
      | "distinct-settlement-clusters"
      | "natural-barrier"
      | "independent-contestable-regions";
    readonly evidenceReference: string;
  };
  readonly children: readonly ProvinceSubdivisionChild[];
}

export interface ProvinceSubdivisionOptions {
  readonly areaToleranceSquareKm: number;
  readonly populationTolerancePersons: number;
}

export interface ProvinceSubdivisionError {
  readonly code:
    | "invalid-recipe"
    | "wrong-parent"
    | "duplicate-child-key"
    | "invalid-child-key"
    | "invalid-child-area"
    | "invalid-child-geometry"
    | "population-unknown"
    | "invalid-population-weight"
    | "population-weight-total-mismatch"
    | "child-area-does-not-reconcile"
    | "population-does-not-reconcile";
  readonly childKey?: string;
  readonly message: string;
}

export interface ProvinceSubdivisionReport {
  readonly valid: boolean;
  readonly errors: readonly ProvinceSubdivisionError[];
  readonly parentAreaSquareKm: number;
  readonly childAreaSquareKm: number;
  readonly areaDifferenceSquareKm: number;
  readonly populationDifferencePersons: number | null;
}

export interface PopulationWeight {
  readonly childKey: string;
  readonly weight: number;
}

export interface PopulationAllocation {
  readonly childKey: string;
  readonly population: number;
}

export interface BigIntAllocation {
  readonly childKey: string;
  readonly value: bigint;
}

export function allocateBigIntByLargestRemainder(
  total: bigint,
  weights: readonly PopulationWeight[]
): readonly BigIntAllocation[] {
  if (typeof total !== "bigint" || total < 0n) {
    throw new RangeError("BigInt allocation total must be a non-negative bigint.");
  }

  if (!Array.isArray(weights) || weights.length === 0) {
    throw new TypeError("At least one bigint allocation weight is required.");
  }

  const seenKeys = new Set<string>();
  let totalWeight = 0n;

  for (const item of weights) {
    requireNonEmpty(item.childKey, "childKey");
    requireNonNegativeInteger(item.weight, `weight for ${item.childKey}`);
    if (seenKeys.has(item.childKey)) {
      throw new TypeError(`Duplicate child allocation key: ${item.childKey}.`);
    }
    seenKeys.add(item.childKey);
    totalWeight += BigInt(item.weight);
  }

  if (totalWeight <= 0n) {
    throw new RangeError("BigInt allocation weights must sum to a positive value.");
  }

  const working = weights.map((item) => {
    const numerator = total * BigInt(item.weight);
    return {
      childKey: item.childKey,
      value: numerator / totalWeight,
      remainder: numerator % totalWeight
    };
  });

  const baseTotal = working.reduce((sum, item) => sum + item.value, 0n);
  let remainder = total - baseTotal;
  const incrementByKey = new Set<string>();

  const remainderOrder = [...working].sort((left, right) => {
    if (left.remainder > right.remainder) return -1;
    if (left.remainder < right.remainder) return 1;
    return asciiCompare(left.childKey, right.childKey);
  });

  for (const item of remainderOrder) {
    if (remainder <= 0n) break;
    incrementByKey.add(item.childKey);
    remainder -= 1n;
  }

  if (remainder !== 0n) {
    throw new Error("BigInt largest-remainder allocation failed to reconcile.");
  }

  return Object.freeze(
    weights.map((item) =>
      Object.freeze({
        childKey: item.childKey,
        value:
          working.find((entry) => entry.childKey === item.childKey)!.value +
          (incrementByKey.has(item.childKey) ? 1n : 0n)
      })
    )
  );
}

export interface SubdivisionSignals {
  readonly parentAreaSquareKm: number;
  readonly maximumGameplayAreaSquareKm: number;
  readonly distinctSettlementClusters: number;
  readonly independentContestableRegions: number;
  readonly majorNaturalBarriers: number;
  /** Informational only: a strategic site alone never forces subdivision. */
  readonly strategicSiteCount: number;
}

export interface SubdivisionDecision {
  readonly shouldSplit: boolean;
  readonly reasons: readonly ProvinceSubdivisionRecipe["splitReason"]["type"][];
}

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const UINT64_MASK = (1n << 64n) - 1n;
const POPULATION_WEIGHT_TOTAL = 10_000;

function asciiCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Stable non-cryptographic identity digest; it is not an integrity checksum. */
function stableIdDigest(parts: readonly string[]): string {
  const input = parts.join("\u001f");
  let hash = FNV_OFFSET;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= BigInt(input.charCodeAt(index));
    hash = (hash * FNV_PRIME) & UINT64_MASK;
  }

  return hash.toString(16).padStart(16, "0");
}

function requireNonEmpty(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${field} must be a non-empty string.`);
  }
}

function requireArea(value: number, field: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${field} must be a positive finite area in km².`);
  }
}

function requireNonNegativeInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field} must be a non-negative safe integer.`);
  }
}

export function deriveProvinceId(
  sourceId: string,
  sourceVersion: string,
  sourceFeatureId: string
): ProvinceId {
  requireNonEmpty(sourceId, "sourceId");
  requireNonEmpty(sourceVersion, "sourceVersion");
  requireNonEmpty(sourceFeatureId, "sourceFeatureId");

  return toProvinceId(
    `province.${stableIdDigest([
      "source-province-id-v1",
      sourceId,
      sourceVersion,
      sourceFeatureId
    ])}`
  );
}

export function deriveChildProvinceId(
  parentProvinceId: ProvinceId,
  recipeId: string,
  childKey: string
): ProvinceId {
  requireNonEmpty(parentProvinceId, "parentProvinceId");
  requireNonEmpty(recipeId, "recipeId");
  requireNonEmpty(childKey, "childKey");

  return toProvinceId(
    `province.${stableIdDigest([
      "child-province-id-v1",
      parentProvinceId,
      recipeId,
      childKey
    ])}`
  );
}

export function allocatePopulationByLargestRemainder(
  totalPopulation: number,
  weights: readonly PopulationWeight[]
): readonly PopulationAllocation[] {
  requireNonNegativeInteger(totalPopulation, "totalPopulation");

  if (!Array.isArray(weights) || weights.length === 0) {
    throw new TypeError("At least one population allocation weight is required.");
  }

  const seenKeys = new Set<string>();
  let totalWeight = 0;

  for (const item of weights) {
    requireNonEmpty(item.childKey, "childKey");
    requireNonNegativeInteger(item.weight, `weight for ${item.childKey}`);

    if (seenKeys.has(item.childKey)) {
      throw new TypeError(`Duplicate child allocation key: ${item.childKey}.`);
    }

    seenKeys.add(item.childKey);
    totalWeight += item.weight;
  }

  if (!Number.isSafeInteger(totalWeight) || totalWeight <= 0) {
    throw new RangeError("Population allocation weights must sum to a positive safe integer.");
  }

  const working = weights.map((item) => {
    const numerator = BigInt(totalPopulation) * BigInt(item.weight);
    const denominator = BigInt(totalWeight);

    return {
      childKey: item.childKey,
      population: Number(numerator / denominator),
      remainder: numerator % denominator
    };
  });

  const baseTotal = working.reduce((sum, item) => sum + item.population, 0);
  let remainderPersons = totalPopulation - baseTotal;

  const remainderOrder = [...working].sort((left, right) => {
    if (left.remainder > right.remainder) return -1;
    if (left.remainder < right.remainder) return 1;
    return asciiCompare(left.childKey, right.childKey);
  });

  const incrementByKey = new Set<string>();
  for (const item of remainderOrder) {
    if (remainderPersons <= 0) break;
    incrementByKey.add(item.childKey);
    remainderPersons -= 1;
  }

  if (remainderPersons !== 0) {
    throw new Error("Largest-remainder allocation failed to reconcile population.");
  }

  return Object.freeze(
    weights.map((item) =>
      Object.freeze({
        childKey: item.childKey,
        population:
          working.find((entry) => entry.childKey === item.childKey)!.population +
          (incrementByKey.has(item.childKey) ? 1 : 0)
      })
    )
  );
}

export function validateProvinceSubdivision(
  parent: ProvinceDefinition,
  recipe: ProvinceSubdivisionRecipe,
  options: ProvinceSubdivisionOptions
): ProvinceSubdivisionReport {
  const errors: ProvinceSubdivisionError[] = [];
  let childArea = 0;
  let populationDifference: number | null = null;

  if (
    !recipe.recipeId.trim() ||
    !recipe.algorithmId.trim() ||
    !recipe.splitReason.evidenceReference.trim()
  ) {
    errors.push({
      code: "invalid-recipe",
      message: "Subdivision recipe, algorithm and split evidence are required."
    });
  }

  if (recipe.parentProvinceId !== parent.id) {
    errors.push({
      code: "wrong-parent",
      message: "Subdivision recipe parentProvinceId does not match the source parent."
    });
  }

  requireArea(parent.areaSquareKm, "parent.areaSquareKm");
  requireNonNegativeInteger(
    parent.population.value ?? 0,
    "parent.population.value"
  );
  if (parent.population.value === null) {
    errors.push({
      code: "population-unknown",
      message: "A subdivision with quantitative population reconciliation needs a parent population total."
    });
  }

  if (
    !Number.isFinite(options.areaToleranceSquareKm) ||
    options.areaToleranceSquareKm < 0 ||
    !Number.isSafeInteger(options.populationTolerancePersons) ||
    options.populationTolerancePersons < 0
  ) {
    throw new RangeError("Subdivision tolerances must be finite and non-negative.");
  }

  if (recipe.children.length < 2) {
    errors.push({
      code: "invalid-recipe",
      message: "A subdivision recipe must produce at least two children."
    });
  }

  const childKeys = new Set<string>();
  let weightTotal = 0;

  for (const child of recipe.children) {
    if (!child.childKey.trim()) {
      errors.push({
        code: "invalid-child-key",
        message: "Every subdivision child requires a stable childKey."
      });
    } else if (childKeys.has(child.childKey)) {
      errors.push({
        code: "duplicate-child-key",
        childKey: child.childKey,
        message: `Duplicate subdivision childKey: ${child.childKey}.`
      });
    }
    childKeys.add(child.childKey);

    if (!Number.isFinite(child.areaSquareKm) || child.areaSquareKm <= 0) {
      errors.push({
        code: "invalid-child-area",
        childKey: child.childKey,
        message: "Child area must be a positive finite square-kilometre value."
      });
    } else {
      childArea += child.areaSquareKm;
    }

    if (
      !Number.isSafeInteger(child.populationWeight) ||
      child.populationWeight < 0
    ) {
      errors.push({
        code: "invalid-population-weight",
        childKey: child.childKey,
        message: "Child population weight must be a non-negative integer in basis points."
      });
    } else {
      weightTotal += child.populationWeight;
    }

    const geometryReport = validateGeometry(child.geometry);
    if (!geometryReport.valid) {
      errors.push({
        code: "invalid-child-geometry",
        childKey: child.childKey,
        message: geometryReport.errors
          .map((geometryError) => geometryError.message)
          .join(" ")
      });
    }
  }

  if (weightTotal !== POPULATION_WEIGHT_TOTAL) {
    errors.push({
      code: "population-weight-total-mismatch",
      message: `Child population weights total ${weightTotal}; expected ${POPULATION_WEIGHT_TOTAL} basis points.`
    });
  }

  const areaDifference = Math.abs(parent.areaSquareKm - childArea);
  if (areaDifference > options.areaToleranceSquareKm) {
    errors.push({
      code: "child-area-does-not-reconcile",
      message: `Child areas differ from parent by ${areaDifference} km².`
    });
  }

  if (parent.population.value !== null && weightTotal === POPULATION_WEIGHT_TOTAL) {
    const allocations = allocatePopulationByLargestRemainder(
      parent.population.value,
      recipe.children.map((child) => ({
        childKey: child.childKey,
        weight: child.populationWeight
      }))
    );
    const allocatedTotal = allocations.reduce(
      (sum, allocation) => sum + allocation.population,
      0
    );
    populationDifference = Math.abs(parent.population.value - allocatedTotal);

    if (populationDifference > options.populationTolerancePersons) {
      errors.push({
        code: "population-does-not-reconcile",
        message: `Allocated child population differs from parent by ${populationDifference} persons.`
      });
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    parentAreaSquareKm: parent.areaSquareKm,
    childAreaSquareKm: childArea,
    areaDifferenceSquareKm: areaDifference,
    populationDifferencePersons: populationDifference
  });
}

export function evaluateSubdivisionNeed(
  signals: SubdivisionSignals
): SubdivisionDecision {
  requireArea(signals.parentAreaSquareKm, "parentAreaSquareKm");
  requireArea(
    signals.maximumGameplayAreaSquareKm,
    "maximumGameplayAreaSquareKm"
  );
  requireNonNegativeInteger(
    signals.distinctSettlementClusters,
    "distinctSettlementClusters"
  );
  requireNonNegativeInteger(
    signals.independentContestableRegions,
    "independentContestableRegions"
  );
  requireNonNegativeInteger(
    signals.majorNaturalBarriers,
    "majorNaturalBarriers"
  );
  requireNonNegativeInteger(signals.strategicSiteCount, "strategicSiteCount");

  const reasons: ProvinceSubdivisionRecipe["splitReason"]["type"][] = [];

  if (signals.parentAreaSquareKm > signals.maximumGameplayAreaSquareKm) {
    reasons.push("large-area");
  }
  if (signals.distinctSettlementClusters >= 2) {
    reasons.push("distinct-settlement-clusters");
  }
  if (signals.majorNaturalBarriers > 0) {
    reasons.push("natural-barrier");
  }
  if (signals.independentContestableRegions >= 2) {
    reasons.push("independent-contestable-regions");
  }

  return Object.freeze({
    shouldSplit: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}

/** Builds children only from a validated, versioned recipe; no equal-area fallback is invented. */
export function createProvinceSubdivision(
  parent: ProvinceDefinition,
  recipe: ProvinceSubdivisionRecipe,
  options: ProvinceSubdivisionOptions
): readonly ProvinceDefinition[] {
  const report = validateProvinceSubdivision(parent, recipe, options);

  if (!report.valid) {
    throw new TypeError(
      `Cannot create province children: ${report.errors
        .map((error) => error.message)
        .join(" ")}`
    );
  }

  const allocations = allocatePopulationByLargestRemainder(
    parent.population.value!,
    recipe.children.map((child) => ({
      childKey: child.childKey,
      weight: child.populationWeight
    }))
  );
  const populationByChildKey = new Map(
    allocations.map((allocation) => [
      allocation.childKey,
      allocation.population
    ] as const)
  );
  const economicAllocations =
    parent.economy.grossOutputMinorUnits === null
      ? []
      : allocateBigIntByLargestRemainder(
          parent.economy.grossOutputMinorUnits,
          recipe.children.map((child) => ({
            childKey: child.childKey,
            weight: child.populationWeight
          }))
        );
  const economyByChildKey = new Map(
    economicAllocations.map((allocation) => [
      allocation.childKey,
      allocation.value
    ] as const)
  );

  return Object.freeze(
    recipe.children.map((child) => {
      const id = deriveChildProvinceId(
        parent.id,
        recipe.recipeId,
        child.childKey
      );

      return Object.freeze({
        id,
        countryId: parent.countryId,
        displayName: `${parent.displayName} — ${child.childKey}`,
        parentProvinceId: parent.id,
        sourceLineage: Object.freeze({
          ...parent.sourceLineage,
          transformationVersion: recipe.algorithmId
        }),
        geometry: child.geometry,
        areaSquareKm: child.areaSquareKm,
        population: Object.freeze({
          value: populationByChildKey.get(child.childKey)!,
          dataClass: parent.population.dataClass,
          sourceLineageIds: parent.population.sourceLineageIds
        }),
        economy: Object.freeze({
          grossOutputMinorUnits:
            parent.economy.grossOutputMinorUnits === null
              ? null
              : economyByChildKey.get(child.childKey)!,
          dataClass: parent.economy.dataClass,
          sourceLineageIds: parent.economy.sourceLineageIds
        })
      });
    })
  );
}
