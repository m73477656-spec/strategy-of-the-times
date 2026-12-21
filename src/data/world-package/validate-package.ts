import {
  validateCountryRoster
} from "../../simulation/domain/country-definition";
import {
  validateSourceManifest,
  validateSourceRecord,
  evaluateWorldBaselineEligibility,
  type SourceRecord
} from "../provenance/source-record";

export type WorldPackageApprovalStatus = "proposed" | "approved";
export type GeometryPackageStatus = "not-imported" | "candidate" | "validated";

export interface WorldPackageSubManifestReference {
  readonly manifestPath: string;
  readonly manifestVersion: string;
  readonly checksum: string;
}

export interface CountryRosterPackageReference {
  readonly manifestPath: string;
  readonly manifestVersion: string;
  readonly rosterChecksum: string;
  readonly expectedPlayableCount: number;
}

export interface TerritoryPackageReference {
  readonly manifestPath: string;
  readonly manifestVersion: string;
  readonly checksum: string;
  readonly territoryCount: number;
}

export interface SourcePackageReference extends WorldPackageSubManifestReference {
  readonly requiredSourceIds: readonly string[];
}

export interface GeometryArtifactDefinition {
  readonly artifactId: string;
  readonly sourceId: string;
  readonly sourceFileSha256: string;
  readonly artifactPath: string;
  readonly artifactSha256: string;
  readonly transformationVersion: string;
  readonly featureCount: number;
  readonly vertexCount: number;
}

export interface WorldPackageGeometry {
  readonly status: GeometryPackageStatus;
  readonly artifactCount: number;
  readonly featureCount: number;
  readonly vertexCount: number;
  readonly artifacts: readonly GeometryArtifactDefinition[];
}

export interface WorldPackageApprovalRecord {
  readonly packageFingerprint: string;
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly decisionRecord: string;
}

export interface WorldPackageManifest {
  readonly manifestVersion: string;
  readonly packageId: string;
  readonly campaignEpoch: string;
  readonly approvalStatus: WorldPackageApprovalStatus;
  readonly approvalRequired: boolean;
  readonly countryRoster: CountryRosterPackageReference;
  readonly territorialRegistry: TerritoryPackageReference;
  readonly sourceManifest: SourcePackageReference;
  readonly geometry: WorldPackageGeometry;
  readonly packageFingerprint?: string | null;
  readonly approvalRecord?: WorldPackageApprovalRecord;
  readonly note?: string;
}

export interface WorldPackageValidationReport {
  readonly status: "invalid" | "valid-candidate" | "valid-approved";
  readonly productionReady: boolean;
  readonly errors: readonly string[];
  readonly blockingReasons: readonly string[];
  readonly playableCountryCount: number;
  readonly territoryCount: number;
  readonly sourceCount: number;
  readonly approvedSourceCount: number;
  readonly blockedSourceCount: number;
  readonly geometryArtifactCount: number;
  readonly geometryFeatureCount: number;
  readonly geometryVertexCount: number;
  readonly packageFingerprint: string;
}

const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const FNV64_PATTERN = /^fnv1a64:[a-f0-9]{16}$/;
const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const UINT64_MASK = (1n << 64n) - 1n;

const EXPECTED_MANIFEST_PATHS = Object.freeze({
  countryRoster: "src/data/manifests/campaign-2025.json",
  territorialRegistry: "src/data/manifests/territorial-entities-2025.json",
  sourceManifest: "data/sources/manifest.json"
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asciiCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function canonicalEncode(value: unknown, ancestors: Set<object>): string {
  if (value === null) return "null;";
  if (value === undefined) return "undefined;";
  if (typeof value === "string") {
    return `string:${value.length}:${value};`;
  }
  if (typeof value === "boolean") {
    return value ? "boolean:1;" : "boolean:0;";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError("Manifest fingerprint cannot include non-finite numbers.");
    }
    return `number:${Object.is(value, -0) ? "0" : value.toString()};`;
  }
  if (typeof value === "bigint") {
    return `bigint:${value.toString()};`;
  }
  if (typeof value === "function" || typeof value === "symbol") {
    throw new TypeError("Manifest fingerprint supports only serializable data.");
  }

  const objectValue = value as object;
  if (ancestors.has(objectValue)) {
    throw new TypeError("Manifest fingerprint cannot include cyclic references.");
  }

  ancestors.add(objectValue);
  try {
    if (Array.isArray(value)) {
      return `array:${value.length}:[${value
        .map((item) => canonicalEncode(item, ancestors))
        .join("")}]`;
    }

    if (value instanceof Map) {
      const entries = [...value.entries()]
        .map(([key, entry]) => ({
          key: canonicalEncode(key, ancestors),
          value: canonicalEncode(entry, ancestors)
        }))
        .sort((left, right) => asciiCompare(left.key, right.key));

      return `map:${entries.length}:{${entries
        .map((entry) => `${entry.key}${entry.value}`)
        .join("")}}`;
    }

    if (value instanceof Set) {
      const entries = [...value.values()]
        .map((entry) => canonicalEncode(entry, ancestors))
        .sort(asciiCompare);
      return `set:${entries.length}:{${entries.join("")}}`;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("Manifest fingerprint supports plain objects only.");
    }

    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort(asciiCompare);
    return `object:${keys.length}:{${keys
      .map((key) => `${canonicalEncode(key, ancestors)}${canonicalEncode(record[key], ancestors)}`)
      .join("")}}`;
  } finally {
    ancestors.delete(objectValue);
  }
}

/** Non-cryptographic canonical content checksum. Do not use for file integrity. */
export function calculateCanonicalDataChecksum(value: unknown): string {
  const canonical = canonicalEncode(value, new Set<object>());
  let hash = FNV_OFFSET;

  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= BigInt(canonical.charCodeAt(index));
    hash = (hash * FNV_PRIME) & UINT64_MASK;
  }

  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

/** Fingerprints package content and references, excluding approval metadata. */
export function calculateWorldPackageFingerprint(
  manifest: WorldPackageManifest
): string {
  const content: Record<string, unknown> = {
    manifestVersion: manifest.manifestVersion,
    packageId: manifest.packageId,
    campaignEpoch: manifest.campaignEpoch,
    countryRoster: manifest.countryRoster,
    territorialRegistry: manifest.territorialRegistry,
    sourceManifest: manifest.sourceManifest,
    geometry: manifest.geometry,
    ...(manifest.note === undefined ? {} : { note: manifest.note })
  };

  return calculateCanonicalDataChecksum(content);
}

function isSafeCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function validateWorldPackageShape(
  value: unknown,
  errors: string[]
): value is WorldPackageManifest {
  if (!isRecord(value)) {
    errors.push("world-package-must-be-an-object");
    return false;
  }

  for (const field of ["manifestVersion", "packageId", "campaignEpoch"]) {
    if (typeof value[field] !== "string" || value[field].trim().length === 0) {
      errors.push(`world-package-missing-${field}`);
    }
  }

  if (value.manifestVersion !== "world-package-2025-candidate-v1") {
    errors.push("world-package-version-mismatch");
  }
  if (value.campaignEpoch !== "2025-01-01T00:00:00.000Z") {
    errors.push("world-package-baseline-epoch-mismatch");
  }
  if (value.approvalStatus !== "proposed" && value.approvalStatus !== "approved") {
    errors.push("world-package-invalid-approval-status");
  }
  if (typeof value.approvalRequired !== "boolean") {
    errors.push("world-package-approval-required-must-be-boolean");
  }
  if (
    value.approvalStatus === "proposed" &&
    value.approvalRequired !== true
  ) {
    errors.push("proposed-world-package-must-require-approval");
  }
  if (
    value.approvalStatus === "approved" &&
    value.approvalRequired !== false
  ) {
    errors.push("approved-world-package-cannot-require-approval");
  }

  for (const field of ["countryRoster", "territorialRegistry", "sourceManifest", "geometry"]) {
    if (!isRecord(value[field])) {
      errors.push(`world-package-missing-${field}`);
    }
  }

  return errors.length === 0;
}

function validateReference(
  reference: unknown,
  fields: readonly string[],
  pathPrefix: string,
  errors: string[]
): reference is Record<string, unknown> {
  if (!isRecord(reference)) {
    errors.push(`missing-${pathPrefix}`);
    return false;
  }

  for (const field of fields) {
    if (
      typeof reference[field] !== "string" ||
      (reference[field] as string).trim().length === 0
    ) {
      errors.push(`missing-${pathPrefix}-${field}`);
    }
  }

  if (
    "checksum" in reference &&
    (typeof reference.checksum !== "string" ||
      !FNV64_PATTERN.test(reference.checksum))
  ) {
    errors.push(`invalid-${pathPrefix}-checksum`);
  }

  return true;
}

function validateGeometryPackage(
  geometry: Record<string, unknown>,
  sourcesById: ReadonlyMap<string, SourceRecord>,
  errors: string[],
  blockingReasons: string[]
): {
  artifactCount: number;
  featureCount: number;
  vertexCount: number;
} {
  const artifactsValue = geometry.artifacts;
  const artifacts = Array.isArray(artifactsValue) ? artifactsValue : [];

  if (!Array.isArray(artifactsValue)) {
    errors.push("geometry-artifacts-must-be-an-array");
  }
  if (!isSafeCount(geometry.artifactCount)) {
    errors.push("invalid-geometry-artifact-count");
  }
  if (!isSafeCount(geometry.featureCount)) {
    errors.push("invalid-geometry-feature-count");
  }
  if (!isSafeCount(geometry.vertexCount)) {
    errors.push("invalid-geometry-vertex-count");
  }
  if (geometry.artifactCount !== artifacts.length) {
    errors.push("geometry-artifact-count-mismatch");
  }

  const artifactIds = new Set<string>();
  const artifactPaths = new Set<string>();
  let featureCount = 0;
  let vertexCount = 0;

  for (const rawArtifact of artifacts) {
    if (!isRecord(rawArtifact)) {
      errors.push("geometry-artifact-must-be-an-object");
      continue;
    }

    const artifact = rawArtifact;
    for (const field of [
      "artifactId",
      "sourceId",
      "sourceFileSha256",
      "artifactPath",
      "artifactSha256",
      "transformationVersion"
    ]) {
      if (
        typeof artifact[field] !== "string" ||
        artifact[field].trim().length === 0
      ) {
        errors.push(`geometry-artifact-missing-${field}`);
      }
    }

    if (
      typeof artifact.artifactSha256 !== "string" ||
      !SHA256_PATTERN.test(artifact.artifactSha256)
    ) {
      errors.push("geometry-artifact-invalid-sha256");
    }
    if (
      typeof artifact.sourceFileSha256 !== "string" ||
      !SHA256_PATTERN.test(artifact.sourceFileSha256)
    ) {
      errors.push("geometry-artifact-invalid-source-sha256");
    }
    if (!isSafeCount(artifact.featureCount) || artifact.featureCount <= 0) {
      errors.push("geometry-artifact-invalid-feature-count");
    } else {
      featureCount += artifact.featureCount;
    }
    if (!isSafeCount(artifact.vertexCount) || artifact.vertexCount < 4) {
      errors.push("geometry-artifact-invalid-vertex-count");
    } else {
      vertexCount += artifact.vertexCount;
    }

    if (typeof artifact.artifactId === "string") {
      if (artifactIds.has(artifact.artifactId)) {
        errors.push("duplicate-geometry-artifact-id");
      }
      artifactIds.add(artifact.artifactId);
    }
    if (typeof artifact.artifactPath === "string") {
      if (artifactPaths.has(artifact.artifactPath)) {
        errors.push("duplicate-geometry-artifact-path");
      }
      artifactPaths.add(artifact.artifactPath);
    }

    const source =
      typeof artifact.sourceId === "string"
        ? sourcesById.get(artifact.sourceId)
        : undefined;

    if (!source) {
      errors.push("geometry-artifact-source-not-in-manifest");
      continue;
    }

    if (source.ingestionStatus !== "approved") {
      errors.push("geometry-source-not-approved");
      blockingReasons.push(`geometry-source-not-approved:${source.sourceId}`);
    }
    if (
      source.sha256 === null ||
      artifact.sourceFileSha256 !== source.sha256
    ) {
      errors.push("geometry-source-checksum-mismatch");
    }
    if (
      source.transformationVersion === null ||
      artifact.transformationVersion !== source.transformationVersion
    ) {
      errors.push("geometry-transformation-version-mismatch");
    }
    if (!source.permittedUses.includes("geometry")) {
      errors.push("geometry-use-not-permitted-by-source");
    }

    const eligibility = evaluateWorldBaselineEligibility(source);
    if (!eligibility.eligible) {
      blockingReasons.push(
        ...eligibility.reasons.map((reason) => `geometry-source:${source.sourceId}:${reason}`)
      );
    }
  }

  if (geometry.featureCount !== featureCount) {
    errors.push("geometry-feature-count-mismatch");
  }
  if (geometry.vertexCount !== vertexCount) {
    errors.push("geometry-vertex-count-mismatch");
  }

  if (geometry.status === "not-imported") {
    if (
      artifacts.length !== 0 ||
      geometry.artifactCount !== 0 ||
      geometry.featureCount !== 0 ||
      geometry.vertexCount !== 0
    ) {
      errors.push("not-imported-geometry-must-have-zero-artifacts-and-features");
    }
    blockingReasons.push("geometry-not-imported");
  } else if (geometry.status === "candidate") {
    if (artifacts.length === 0) {
      errors.push("candidate-geometry-requires-artifact-records");
    }
    blockingReasons.push("geometry-artifacts-not-production-approved");
  } else if (geometry.status === "validated") {
    if (artifacts.length === 0) {
      errors.push("validated-geometry-requires-artifacts");
    }
  } else {
    errors.push("invalid-geometry-package-status");
  }

  return {
    artifactCount: artifacts.length,
    featureCount,
    vertexCount
  };
}

export function validateWorldPackage(
  packageValue: unknown,
  countryManifestValue: unknown,
  territoryManifestValue: unknown,
  sourceManifestValue: unknown
): WorldPackageValidationReport {
  const errors: string[] = [];
  const blockingReasons: string[] = [];

  if (!validateWorldPackageShape(packageValue, errors)) {
    const fallbackFingerprint = calculateCanonicalDataChecksum(packageValue);
    return Object.freeze({
      status: "invalid",
      productionReady: false,
      errors: Object.freeze(errors),
      blockingReasons: Object.freeze(["world-package-invalid-shape"]),
      playableCountryCount: 0,
      territoryCount: 0,
      sourceCount: 0,
      approvedSourceCount: 0,
      blockedSourceCount: 0,
      geometryArtifactCount: 0,
      geometryFeatureCount: 0,
      geometryVertexCount: 0,
      packageFingerprint: fallbackFingerprint
    });
  }

  const manifest = packageValue as WorldPackageManifest;
  const countryRosterReport = validateCountryRoster(
    countryManifestValue,
    territoryManifestValue
  );
  const countryRosterReportRecord =
    countryRosterReport as unknown as Record<string, unknown>;
  const countryRosterStatus = String(countryRosterReportRecord.status ?? "unknown");
  const countryRosterErrors = Array.isArray(countryRosterReportRecord.errors)
    ? countryRosterReportRecord.errors
    : [];
  if (countryRosterStatus === "invalid") {
    errors.push(...countryRosterErrors.map((error) => `country-roster:${String(error)}`));
  }

  const sourceManifestReport = validateSourceManifest(sourceManifestValue);
  if (sourceManifestReport.status === "invalid") {
    errors.push(...sourceManifestReport.errors.map((error) => `source-manifest:${error}`));
  }

  const countryManifest = isRecord(countryManifestValue) ? countryManifestValue : {};
  const territoryManifest = isRecord(territoryManifestValue) ? territoryManifestValue : {};
  const sourceManifest = isRecord(sourceManifestValue) ? sourceManifestValue : {};

  const countryReferenceValid = validateReference(
    manifest.countryRoster,
    ["manifestPath", "manifestVersion", "rosterChecksum"],
    "country-roster",
    errors
  );
  const territoryReferenceValid = validateReference(
    manifest.territorialRegistry,
    ["manifestPath", "manifestVersion", "checksum"],
    "territorial-registry",
    errors
  );
  const sourceReferenceValid = validateReference(
    manifest.sourceManifest,
    ["manifestPath", "manifestVersion", "checksum"],
    "source-manifest",
    errors
  );

  if (countryReferenceValid) {
    if (manifest.countryRoster.manifestPath !== EXPECTED_MANIFEST_PATHS.countryRoster) {
      errors.push("country-roster-path-mismatch");
    }
    if (manifest.countryRoster.manifestVersion !== countryManifest.manifestVersion) {
      errors.push("country-roster-version-mismatch");
    }
    if (manifest.countryRoster.rosterChecksum !== countryManifest.rosterChecksum) {
      errors.push("country-roster-checksum-mismatch");
    }
    if (manifest.countryRoster.expectedPlayableCount !== countryManifest.expectedPlayableCount) {
      errors.push("country-roster-count-mismatch");
    }
  }

  if (territoryReferenceValid) {
    if (manifest.territorialRegistry.manifestPath !== EXPECTED_MANIFEST_PATHS.territorialRegistry) {
      errors.push("territorial-registry-path-mismatch");
    }
    if (manifest.territorialRegistry.manifestVersion !== territoryManifest.manifestVersion) {
      errors.push("territorial-registry-version-mismatch");
    }
    if (
      manifest.territorialRegistry.territoryCount !==
      (Array.isArray(territoryManifest.territories)
        ? territoryManifest.territories.length
        : -1)
    ) {
      errors.push("territorial-registry-count-mismatch");
    }
    if (
      manifest.territorialRegistry.checksum !==
      calculateCanonicalDataChecksum(territoryManifestValue)
    ) {
      errors.push("territorial-registry-checksum-mismatch");
    }
  }

  if (sourceReferenceValid) {
    if (manifest.sourceManifest.manifestPath !== EXPECTED_MANIFEST_PATHS.sourceManifest) {
      errors.push("source-manifest-path-mismatch");
    }
    if (manifest.sourceManifest.manifestVersion !== sourceManifest.manifestVersion) {
      errors.push("source-manifest-version-mismatch");
    }
    if (
      manifest.sourceManifest.checksum !==
      calculateCanonicalDataChecksum(sourceManifestValue)
    ) {
      errors.push("source-manifest-checksum-mismatch");
    }
  }

  if (manifest.campaignEpoch !== countryManifest.campaignEpoch) {
    errors.push("world-package-country-epoch-mismatch");
  }
  if (manifest.campaignEpoch !== territoryManifest.campaignEpoch) {
    errors.push("world-package-territory-epoch-mismatch");
  }
  if (manifest.campaignEpoch !== sourceManifest.baselineEpoch) {
    errors.push("world-package-source-epoch-mismatch");
  }

  const sourceRecords = Array.isArray(sourceManifest.sources)
    ? sourceManifest.sources
    : [];
  const sourcesById = new Map<string, SourceRecord>();
  for (const rawSource of sourceRecords) {
    const validation = validateSourceRecord(rawSource);
    if (!validation.valid || !validation.record) {
      errors.push(...validation.errors.map((error) => `source-record:${error}`));
      continue;
    }
    sourcesById.set(validation.record.sourceId, validation.record);
  }

  const requiredSourceIds = Array.isArray(manifest.sourceManifest.requiredSourceIds)
    ? manifest.sourceManifest.requiredSourceIds
    : [];
  if (requiredSourceIds.length === 0) {
    errors.push("required-source-ids-must-be-non-empty");
  } else if (new Set(requiredSourceIds).size !== requiredSourceIds.length) {
    errors.push("duplicate-required-source-id");
  }

  let approvedSourceCount = 0;
  let blockedSourceCount = 0;
  for (const sourceId of requiredSourceIds) {
    const source = sourcesById.get(sourceId);
    if (!source) {
      errors.push(`required-source-not-found:${sourceId}`);
      blockedSourceCount += 1;
      continue;
    }

    if (source.ingestionStatus === "approved") {
      approvedSourceCount += 1;
    } else {
      blockedSourceCount += 1;
      blockingReasons.push(`source-not-approved:${sourceId}`);
    }

    const eligibility = evaluateWorldBaselineEligibility(source, manifest.campaignEpoch);
    if (!eligibility.eligible) {
      blockingReasons.push(
        ...eligibility.reasons.map((reason) => `source:${sourceId}:${reason}`)
      );
    }
  }

  if (countryRosterStatus !== "valid-approved" && countryRosterStatus !== "approved") {
    blockingReasons.push("country-roster-not-approved");
  }
  if (territoryManifest.approvalStatus !== "approved") {
    blockingReasons.push("territorial-registry-not-approved");
  }
  if (manifest.approvalStatus !== "approved" || manifest.approvalRequired) {
    blockingReasons.push("world-package-owner-approval-missing");
  }

  const geometryReport = validateGeometryPackage(
    manifest.geometry as unknown as Record<string, unknown>,
    sourcesById,
    errors,
    blockingReasons
  );

  const fingerprint = calculateWorldPackageFingerprint(manifest);
  if (
    manifest.packageFingerprint !== undefined &&
    manifest.packageFingerprint !== null &&
    !FNV64_PATTERN.test(manifest.packageFingerprint)
  ) {
    errors.push("world-package-fingerprint-invalid");
  } else if (
    manifest.packageFingerprint !== undefined &&
    manifest.packageFingerprint !== null &&
    manifest.packageFingerprint !== fingerprint
  ) {
    errors.push("world-package-fingerprint-mismatch");
  }

  if (manifest.approvalStatus === "approved") {
    const approval = manifest.approvalRecord as unknown;
    if (!isRecord(approval)) {
      errors.push("world-package-approval-record-missing");
    } else {
      if (approval.packageFingerprint !== fingerprint) {
        errors.push("world-package-approval-fingerprint-mismatch");
      }
      if (
        typeof approval.approvedBy !== "string" ||
        approval.approvedBy.trim().length === 0 ||
        typeof approval.decisionRecord !== "string" ||
        approval.decisionRecord.trim().length === 0 ||
        typeof approval.approvedAt !== "string" ||
        !Number.isFinite(Date.parse(approval.approvedAt))
      ) {
        errors.push("world-package-approval-record-incomplete");
      }
    }
  } else if (manifest.approvalRecord !== undefined) {
    errors.push("proposed-world-package-cannot-carry-production-approval");
  }

  const productionReady =
    errors.length === 0 &&
    blockingReasons.length === 0 &&
    manifest.approvalStatus === "approved" &&
    manifest.approvalRequired === false;

  return Object.freeze({
    status:
      errors.length > 0
        ? "invalid"
        : productionReady
          ? "valid-approved"
          : "valid-candidate",
    productionReady,
    errors: Object.freeze([...new Set(errors)].sort(asciiCompare)),
    blockingReasons: Object.freeze([...new Set(blockingReasons)].sort(asciiCompare)),
    playableCountryCount: manifest.countryRoster.expectedPlayableCount,
    territoryCount: Array.isArray(territoryManifest.territories)
      ? territoryManifest.territories.length
      : 0,
    sourceCount: sourceRecords.length,
    approvedSourceCount,
    blockedSourceCount,
    geometryArtifactCount: geometryReport.artifactCount,
    geometryFeatureCount: geometryReport.featureCount,
    geometryVertexCount: geometryReport.vertexCount,
    packageFingerprint: fingerprint
  });
}

export function assertWorldPackageProductionReady(
  packageValue: unknown,
  countryManifestValue: unknown,
  territoryManifestValue: unknown,
  sourceManifestValue: unknown
): asserts packageValue is WorldPackageManifest {
  const report = validateWorldPackage(
    packageValue,
    countryManifestValue,
    territoryManifestValue,
    sourceManifestValue
  );

  if (!report.productionReady || report.status !== "valid-approved") {
    const reasons = [...report.errors, ...report.blockingReasons];
    throw new Error(
      `World package is not production-ready: ${reasons.join(", ")}`
    );
  }
}
