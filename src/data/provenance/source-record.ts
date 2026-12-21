export type SourceDataClass = "verified" | "estimate" | "gameplay";
export type SourceAccessClass = "public" | "restricted" | "private";
export type SourceIngestionStatus = "blocked" | "candidate" | "approved";

export type SourceLicenseStatus =
  | "approved"
  | "unverified"
  | "requires-permission"
  | "odbl-review-required"
  | "blocked";

export interface SourceLicense {
  readonly licenseId: string | null;
  readonly status: SourceLicenseStatus;
  readonly commercialUse: boolean | null;
  readonly redistribution: boolean | null;
  readonly attributionRequired: boolean | null;
  readonly notes?: string;
}

export interface SourceObservationPeriod {
  readonly start: string;
  readonly end: string;
}

export interface ActorSourceAccess {
  readonly actorId: string;
  readonly knownAtDay: number;
  readonly acquisitionEventId: string;
}

export interface SourceRecord {
  readonly sourceId: string;
  readonly publisher: string;
  readonly title: string;
  readonly sourceVersion: string;
  readonly releaseId: string;
  readonly retrievedAt: string | null;
  readonly publishedAt: string | null;
  readonly validAt: string | null;
  readonly observationPeriod: SourceObservationPeriod | null;
  readonly dataClass: SourceDataClass;
  readonly accessClass: SourceAccessClass;
  readonly license: SourceLicense;
  readonly sha256: string | null;
  readonly transformationVersion: string | null;
  readonly lineageIds: readonly string[];
  readonly ingestionStatus: SourceIngestionStatus;
  readonly permittedUses: readonly string[];
  readonly restrictions?: readonly string[];
  readonly actorAccess?: readonly ActorSourceAccess[];
}

export interface SourceManifest {
  readonly manifestVersion: string;
  readonly baselineEpoch: string;
  readonly sources: readonly SourceRecord[];
  readonly note?: string;
}

export interface SourceRecordValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly record?: SourceRecord;
}

export interface SourceManifestValidationReport {
  readonly status: "valid-candidate" | "invalid";
  readonly sourceCount: number;
  readonly approvedForIngestionCount: number;
  readonly blockedIngestionCount: number;
  readonly errors: readonly string[];
}

export interface SourceEligibilityResult {
  readonly eligible: boolean;
  readonly reasons: readonly string[];
}

const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const DATA_CLASSES = new Set<SourceDataClass>([
  "verified",
  "estimate",
  "gameplay"
]);

const ACCESS_CLASSES = new Set<SourceAccessClass>([
  "public",
  "restricted",
  "private"
]);

const INGESTION_STATUSES = new Set<SourceIngestionStatus>([
  "blocked",
  "candidate",
  "approved"
]);

const LICENSE_STATUSES = new Set<SourceLicenseStatus>([
  "approved",
  "unverified",
  "requires-permission",
  "odbl-review-required",
  "blocked"
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validateActorAccess(
  value: unknown,
  errors: string[]
): readonly ActorSourceAccess[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (!Array.isArray(value)) {
    errors.push("actor-access-must-be-an-array");
    return undefined;
  }

  const seenActors = new Set<string>();
  const entries: ActorSourceAccess[] = [];

  for (const raw of value) {
    if (!isRecord(raw)) {
      errors.push("actor-access-entry-must-be-an-object");
      continue;
    }

    if (!isNonEmptyString(raw.actorId)) {
      errors.push("actor-access-missing-actor-id");
      continue;
    }

    if (
      !Number.isSafeInteger(raw.knownAtDay) ||
      (raw.knownAtDay as number) < 0
    ) {
      errors.push("actor-access-missing-actor-scoped-known-at");
      continue;
    }

    if (!isNonEmptyString(raw.acquisitionEventId)) {
      errors.push("actor-access-missing-acquisition-event");
      continue;
    }

    if (seenActors.has(raw.actorId)) {
      errors.push("duplicate-actor-access-entry");
      continue;
    }

    seenActors.add(raw.actorId);
    entries.push(
      Object.freeze({
        actorId: raw.actorId,
        knownAtDay: raw.knownAtDay as number,
        acquisitionEventId: raw.acquisitionEventId
      })
    );
  }

  return Object.freeze(entries);
}

/**
 * Validates one source record. A blocked/candidate source may intentionally
 * omit an exact file checksum or final licence decision; an approved source may not.
 */
export function validateSourceRecord(value: unknown): SourceRecordValidationResult {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze(["source-record-must-be-an-object"])
    });
  }

  for (const field of [
    "sourceId",
    "publisher",
    "title",
    "sourceVersion",
    "releaseId"
  ]) {
    if (!isNonEmptyString(value[field])) {
      errors.push(`missing-${field}`);
    }
  }

  if (!DATA_CLASSES.has(value.dataClass as SourceDataClass)) {
    errors.push("invalid-data-class");
  }

  if (!ACCESS_CLASSES.has(value.accessClass as SourceAccessClass)) {
    errors.push("invalid-access-class");
  }

  if (!INGESTION_STATUSES.has(value.ingestionStatus as SourceIngestionStatus)) {
    errors.push("invalid-ingestion-status");
  }

  if (!isRecord(value.license)) {
    errors.push("missing-license-record");
  } else {
    if (!LICENSE_STATUSES.has(value.license.status as SourceLicenseStatus)) {
      errors.push("invalid-license-status");
    }

    if (
      value.license.licenseId !== null &&
      !isNonEmptyString(value.license.licenseId)
    ) {
      errors.push("invalid-license-id");
    }

    if (value.ingestionStatus === "approved") {
      if (!isNonEmptyString(value.license.licenseId)) {
        errors.push("approved-source-missing-license-id");
      }
      if (value.license.status !== "approved") {
        errors.push("approved-source-license-not-approved");
      }
      if (
        value.license.commercialUse !== true ||
        value.license.redistribution !== true
      ) {
        errors.push("approved-source-commercial-rights-not-cleared");
      }
    }
  }

  if (
    value.sha256 !== null &&
    (typeof value.sha256 !== "string" || !SHA256_PATTERN.test(value.sha256))
  ) {
    errors.push("invalid-source-sha256");
  }

  if (value.ingestionStatus === "approved" && !SHA256_PATTERN.test(
    typeof value.sha256 === "string" ? value.sha256 : ""
  )) {
    errors.push("approved-source-missing-sha256");
  }

  if (value.ingestionStatus === "approved") {
    if (!isIsoDate(value.retrievedAt)) {
      errors.push("approved-source-missing-retrieval-timestamp");
    }
    if (!isIsoDate(value.publishedAt)) {
      errors.push("approved-source-missing-published-at");
    }
    if (!isIsoDate(value.validAt)) {
      errors.push("approved-source-missing-valid-at");
    }
    if (!isNonEmptyString(value.transformationVersion)) {
      errors.push("approved-source-missing-transformation-version");
    }
  }

  if (
    value.validAt !== null &&
    value.validAt !== undefined &&
    !isIsoDate(value.validAt)
  ) {
    errors.push("invalid-valid-at");
  }

  if (
    value.publishedAt !== null &&
    value.publishedAt !== undefined &&
    !isIsoDate(value.publishedAt)
  ) {
    errors.push("invalid-published-at");
  }

  if (
    value.retrievedAt !== null &&
    value.retrievedAt !== undefined &&
    !isIsoDate(value.retrievedAt)
  ) {
    errors.push("invalid-retrieved-at");
  }

  let observationPeriod: SourceObservationPeriod | null = null;
  if (value.observationPeriod !== null && value.observationPeriod !== undefined) {
    if (
      !isRecord(value.observationPeriod) ||
      !isIsoDate(value.observationPeriod.start) ||
      !isIsoDate(value.observationPeriod.end)
    ) {
      errors.push("invalid-observation-period");
    } else if (
      Date.parse(value.observationPeriod.start) >
      Date.parse(value.observationPeriod.end)
    ) {
      errors.push("observation-period-start-after-end");
    } else {
      observationPeriod = Object.freeze({
        start: value.observationPeriod.start,
        end: value.observationPeriod.end
      });
    }
  } else if (value.ingestionStatus === "approved") {
    errors.push("approved-source-missing-observation-period");
  }

  if (!Array.isArray(value.lineageIds) || value.lineageIds.length === 0) {
    errors.push("source-missing-lineage");
  } else if (
    !value.lineageIds.every(isNonEmptyString) ||
    new Set(value.lineageIds).size !== value.lineageIds.length
  ) {
    errors.push("invalid-source-lineage");
  }

  if (!Array.isArray(value.permittedUses) ||
      !value.permittedUses.every(isNonEmptyString)) {
    errors.push("invalid-permitted-uses");
  }

  const actorAccess = validateActorAccess(value.actorAccess, errors);

  if (
    value.accessClass !== "public" &&
    value.ingestionStatus === "approved" &&
    (!actorAccess || actorAccess.length === 0)
  ) {
    errors.push("private-source-missing-actor-access");
  }

  if (errors.length > 0) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze(errors)
    });
  }

  const license = value.license as SourceLicense;
  const normalized: SourceRecord = Object.freeze({
    sourceId: value.sourceId as string,
    publisher: value.publisher as string,
    title: value.title as string,
    sourceVersion: value.sourceVersion as string,
    releaseId: value.releaseId as string,
    retrievedAt: (value.retrievedAt ?? null) as string | null,
    publishedAt: (value.publishedAt ?? null) as string | null,
    validAt: (value.validAt ?? null) as string | null,
    observationPeriod,
    dataClass: value.dataClass as SourceDataClass,
    accessClass: value.accessClass as SourceAccessClass,
    license: Object.freeze({ ...license }),
    sha256: (value.sha256 ?? null) as string | null,
    transformationVersion:
      (value.transformationVersion ?? null) as string | null,
    lineageIds: Object.freeze([...(value.lineageIds as string[])]),
    ingestionStatus: value.ingestionStatus as SourceIngestionStatus,
    permittedUses: Object.freeze([...(value.permittedUses as string[])]),
    ...(Array.isArray(value.restrictions)
      ? { restrictions: Object.freeze(value.restrictions.filter(isNonEmptyString)) }
      : {}),
    ...(actorAccess === undefined ? {} : { actorAccess })
  });

  return Object.freeze({
    valid: true,
    errors: Object.freeze([]),
    record: normalized
  });
}

export function validateSourceManifest(
  value: unknown
): SourceManifestValidationReport {
  if (!isRecord(value)) {
    return Object.freeze({
      status: "invalid",
      sourceCount: 0,
      approvedForIngestionCount: 0,
      blockedIngestionCount: 0,
      errors: Object.freeze(["source-manifest-must-be-an-object"])
    });
  }

  const errors: string[] = [];
  if (value.manifestVersion !== "source-manifest-2025-candidate-v1") {
    errors.push("unexpected-source-manifest-version");
  }
  if (value.baselineEpoch !== "2025-01-01T00:00:00.000Z") {
    errors.push("source-manifest-baseline-epoch-mismatch");
  }
  if (!Array.isArray(value.sources)) {
    errors.push("source-manifest-sources-must-be-an-array");
    return Object.freeze({
      status: "invalid",
      sourceCount: 0,
      approvedForIngestionCount: 0,
      blockedIngestionCount: 0,
      errors: Object.freeze(errors)
    });
  }

  const sourceIds = new Set<string>();
  let approvedForIngestionCount = 0;
  let blockedIngestionCount = 0;

  for (const raw of value.sources) {
    const validation = validateSourceRecord(raw);
    if (!validation.valid) {
      errors.push(...validation.errors);
      continue;
    }

    const record = validation.record!;
    if (sourceIds.has(record.sourceId)) {
      errors.push(`duplicate-source-id:${record.sourceId}`);
    }
    sourceIds.add(record.sourceId);

    if (record.ingestionStatus === "approved") {
      approvedForIngestionCount += 1;
    } else {
      blockedIngestionCount += 1;
    }
  }

  return Object.freeze({
    status: errors.length === 0 ? "valid-candidate" : "invalid",
    sourceCount: value.sources.length,
    approvedForIngestionCount,
    blockedIngestionCount,
    errors: Object.freeze(errors)
  });
}

export function evaluateWorldBaselineEligibility(
  source: SourceRecord,
  baselineEpoch = "2025-01-01T00:00:00.000Z"
): SourceEligibilityResult {
  const reasons: string[] = [];
  const validation = validateSourceRecord(source);

  if (!validation.valid) {
    reasons.push("source-record-invalid");
  }
  if (source.dataClass === "gameplay") {
    reasons.push("gameplay-data-is-not-world-baseline");
  }
  if (source.ingestionStatus !== "approved") {
    reasons.push("source-ingestion-not-approved");
  }
  if (
    source.license.status !== "approved" ||
    source.license.commercialUse !== true ||
    source.license.redistribution !== true
  ) {
    reasons.push("source-rights-not-cleared");
  }
  if (!source.sha256 || !SHA256_PATTERN.test(source.sha256)) {
    reasons.push("source-file-checksum-not-verified");
  }
  if (!isIsoDate(baselineEpoch) || !source.validAt ||
      !isIsoDate(source.validAt) || Date.parse(source.validAt) > Date.parse(baselineEpoch)) {
    reasons.push("source-valid-time-does-not-cover-baseline");
  }
  if (
    !source.observationPeriod ||
    Date.parse(source.observationPeriod.start) > Date.parse(baselineEpoch) ||
    Date.parse(source.observationPeriod.end) < Date.parse(baselineEpoch)
  ) {
    reasons.push("observation-period-does-not-cover-baseline");
  }
  if (!source.permittedUses.includes("world-baseline")) {
    reasons.push("world-baseline-use-not-permitted");
  }

  return Object.freeze({
    eligible: reasons.length === 0,
    reasons: Object.freeze(reasons)
  });
}

function campaignDateForDay(asOfDay: number): number {
  return Date.parse("2025-01-01T00:00:00.000Z") + asOfDay * 86_400_000;
}

export function evaluateActorKnowledgeEligibility(
  source: SourceRecord,
  actorId: string,
  asOfDay: number
): SourceEligibilityResult {
  const reasons: string[] = [];

  if (!isNonEmptyString(actorId)) {
    reasons.push("actor-id-required");
  }
  if (!Number.isSafeInteger(asOfDay) || asOfDay < 0) {
    reasons.push("invalid-actor-as-of-day");
  }
  if (!validateSourceRecord(source).valid) {
    reasons.push("source-record-invalid");
  }
  if (source.dataClass === "gameplay") {
    reasons.push("gameplay-data-is-not-actor-knowledge");
  }
  if (source.ingestionStatus !== "approved") {
    reasons.push("source-ingestion-not-approved");
  }
  if (
    source.license.status !== "approved" ||
    source.license.redistribution !== true
  ) {
    reasons.push("source-rights-not-cleared");
  }
  if (!source.permittedUses.includes("actor-knowledge")) {
    reasons.push("actor-knowledge-use-not-permitted");
  }

  const asOfTimestamp = campaignDateForDay(asOfDay);

  if (source.accessClass === "public") {
    if (!source.publishedAt || !isIsoDate(source.publishedAt) ||
        Date.parse(source.publishedAt) > asOfTimestamp) {
      reasons.push("not-public-by-actor-as-of");
    }
  } else {
    const grant = source.actorAccess?.find(
      (access) => access.actorId === actorId
    );
    if (!grant) {
      reasons.push("actor-has-no-source-acquisition-record");
    } else if (grant.knownAtDay > asOfDay) {
      reasons.push("actor-acquired-source-after-as-of");
    }
  }

  return Object.freeze({
    eligible: reasons.length === 0,
    reasons: Object.freeze(reasons)
  });
}

export function getActorEligibleSourceRecords(
  sources: readonly SourceRecord[],
  actorId: string,
  asOfDay: number
): readonly SourceRecord[] {
  return Object.freeze(
    sources.filter(
      (source) =>
        evaluateActorKnowledgeEligibility(source, actorId, asOfDay).eligible
    )
  );
}
