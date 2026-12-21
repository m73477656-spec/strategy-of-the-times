import type { ActorId, EventId } from "./ids";

export type ActorKnowledgeStatus =
  | "known"
  | "estimated"
  | "unknown"
  | "disputed"
  | "stale";

export type KnowledgeConfidence =
  | "very-high"
  | "high"
  | "medium"
  | "low"
  | "very-low"
  | "none";

export interface ActorKnowledgeSource {
  readonly publisher: string;
  readonly recordId: string;
  readonly url?: string;
}

export interface KnowledgeObservationPeriod {
  readonly start: string;
  readonly end: string;
}

export interface KnowledgeUncertaintyRange {
  readonly lower: number;
  readonly upper: number;
  readonly unit: string;
}

export interface ActorKnowledgeEntry {
  readonly actorId: ActorId;
  readonly factId: string;
  readonly fieldId: string;
  /** Missing value is intentional for unknown or undisclosed information. */
  readonly value?: unknown;
  readonly unit?: string;
  readonly status: ActorKnowledgeStatus;
  /** ISO-8601 instant when the asserted value is valid in World Baseline. */
  readonly validAt: string;
  readonly observationPeriod: KnowledgeObservationPeriod;
  /** Campaign-day offset of public release; null for non-public sources. */
  readonly publishedAtDay: number | null;
  /** Campaign-day offset when this particular actor first acquired the entry. */
  readonly knownAtDay: number;
  readonly confidence: KnowledgeConfidence;
  readonly sourceVersion: string;
  readonly source: ActorKnowledgeSource;
  readonly licenseId: string;
  readonly checksum: string;
  readonly transformationVersion: string;
  readonly uncertainty?: KnowledgeUncertaintyRange;
  readonly lineageIds: readonly string[];
  /** Required to justify actor access before a later public release. */
  readonly acquisitionEventId?: EventId;
  readonly expiresAtDay?: number;
}

export interface ActorKnowledgeReadModel {
  readonly actorId: ActorId;
  readonly asOfDay: number;
  readonly entries: readonly ActorKnowledgeEntry[];
}

const STATUSES = new Set<ActorKnowledgeStatus>([
  "known",
  "estimated",
  "unknown",
  "disputed",
  "stale"
]);

const CONFIDENCE_LEVELS = new Set<KnowledgeConfidence>([
  "very-high",
  "high",
  "medium",
  "low",
  "very-low",
  "none"
]);

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`Actor knowledge ${field} must be a non-empty string.`);
  }
}

function assertDay(value: unknown, field: string): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new RangeError(`Actor knowledge ${field} must be a non-negative safe integer.`);
  }
}

function assertIsoDate(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw new TypeError(`Actor knowledge ${field} must be a valid ISO-8601 date.`);
  }
}

/** Copies and freezes only data-only values; functions, cycles and platform objects are rejected. */
function cloneKnowledgeValue<T>(
  value: T,
  ancestors: WeakSet<object> = new WeakSet<object>()
): T {
  if (typeof value !== "object" || value === null) {
    if (
      typeof value === "function" ||
      typeof value === "symbol"
    ) {
      throw new TypeError("Actor knowledge values must be serializable data.");
    }

    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new TypeError("Actor knowledge values cannot contain non-finite numbers.");
    }

    return value;
  }

  if (ancestors.has(value)) {
    throw new TypeError("Actor knowledge values cannot contain cyclic references.");
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return Object.freeze(
        value.map((entry) => cloneKnowledgeValue(entry, ancestors))
      ) as T;
    }

    if (value instanceof Map) {
      const clone = new Map<unknown, unknown>();
      for (const [key, entry] of value) {
        clone.set(
          cloneKnowledgeValue(key, ancestors),
          cloneKnowledgeValue(entry, ancestors)
        );
      }
      return clone as T;
    }

    if (value instanceof Set) {
      const clone = new Set<unknown>();
      for (const entry of value) {
        clone.add(cloneKnowledgeValue(entry, ancestors));
      }
      return clone as T;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("Actor knowledge supports only plain data objects.");
    }

    const clone: Record<string, unknown> =
      prototype === null ? Object.create(null) as Record<string, unknown> : {};

    for (const key of Object.keys(value as Record<string, unknown>)) {
      clone[key] = cloneKnowledgeValue(
        (value as Record<string, unknown>)[key],
        ancestors
      );
    }

    return Object.freeze(clone) as T;
  } finally {
    ancestors.delete(value);
  }
}

function normalizeEntry(entry: ActorKnowledgeEntry): ActorKnowledgeEntry {
  if (typeof entry !== "object" || entry === null) {
    throw new TypeError("Actor knowledge entry must be an object.");
  }

  assertNonEmptyString(entry.actorId, "actorId");
  assertNonEmptyString(entry.factId, "factId");
  assertNonEmptyString(entry.fieldId, "fieldId");
  assertNonEmptyString(entry.sourceVersion, "sourceVersion");
  assertNonEmptyString(entry.source?.publisher, "source.publisher");
  assertNonEmptyString(entry.source?.recordId, "source.recordId");
  assertNonEmptyString(entry.licenseId, "licenseId");
  assertNonEmptyString(entry.checksum, "checksum");
  assertNonEmptyString(entry.transformationVersion, "transformationVersion");

  if (!STATUSES.has(entry.status)) {
    throw new TypeError("Actor knowledge status is invalid.");
  }

  if (!CONFIDENCE_LEVELS.has(entry.confidence)) {
    throw new TypeError("Actor knowledge confidence is invalid.");
  }

  assertIsoDate(entry.validAt, "validAt");
  assertIsoDate(entry.observationPeriod?.start, "observationPeriod.start");
  assertIsoDate(entry.observationPeriod?.end, "observationPeriod.end");

  if (
    Date.parse(entry.observationPeriod.start) >
    Date.parse(entry.observationPeriod.end)
  ) {
    throw new RangeError("Actor knowledge observation period starts after it ends.");
  }

  assertDay(entry.knownAtDay, "knownAtDay");

  if (entry.publishedAtDay !== null) {
    assertDay(entry.publishedAtDay, "publishedAtDay");
  }

  if (
    entry.publishedAtDay !== null &&
    entry.knownAtDay < entry.publishedAtDay &&
    !entry.acquisitionEventId
  ) {
    throw new TypeError(
      "Knowledge cannot predate public release without an actor-specific acquisition event."
    );
  }

  if (entry.expiresAtDay !== undefined) {
    assertDay(entry.expiresAtDay, "expiresAtDay");
    if (entry.expiresAtDay < entry.knownAtDay) {
      throw new RangeError("Actor knowledge cannot expire before it is acquired.");
    }
  }

  if (entry.status === "unknown" && entry.value !== undefined) {
    throw new TypeError("Unknown actor knowledge must not contain a numeric or factual value.");
  }

  if (entry.uncertainty) {
    if (
      !Number.isFinite(entry.uncertainty.lower) ||
      !Number.isFinite(entry.uncertainty.upper) ||
      entry.uncertainty.lower > entry.uncertainty.upper
    ) {
      throw new RangeError("Actor knowledge uncertainty range is invalid.");
    }

    assertNonEmptyString(entry.uncertainty.unit, "uncertainty.unit");
  }

  if (!Array.isArray(entry.lineageIds)) {
    throw new TypeError("Actor knowledge lineageIds must be an array.");
  }

  const lineageIds = entry.lineageIds.map((id) => {
    assertNonEmptyString(id, "lineageId");
    return id;
  });

  if (new Set(lineageIds).size !== lineageIds.length) {
    throw new TypeError("Actor knowledge lineage IDs must be unique.");
  }

  return Object.freeze({
    ...entry,
    source: cloneKnowledgeValue(entry.source),
    observationPeriod: Object.freeze({ ...entry.observationPeriod }),
    ...(entry.value === undefined
      ? {}
      : { value: cloneKnowledgeValue(entry.value) }),
    ...(entry.uncertainty
      ? { uncertainty: Object.freeze({ ...entry.uncertainty }) }
      : {}),
    lineageIds: Object.freeze(lineageIds)
  });
}

export function normalizeActorKnowledgeEntries(
  entries: readonly ActorKnowledgeEntry[]
): readonly ActorKnowledgeEntry[] {
  if (!Array.isArray(entries)) {
    throw new TypeError("Actor knowledge entries must be an array.");
  }

  const normalized = entries.map(normalizeEntry);
  const keys = new Set<string>();

  for (const entry of normalized) {
    const key = `${entry.actorId}\u001f${entry.factId}\u001f${entry.fieldId}\u001f${entry.knownAtDay}`;
    if (keys.has(key)) {
      throw new TypeError("Duplicate actor knowledge fact, field and acquisition day.");
    }
    keys.add(key);
  }

  return Object.freeze(normalized);
}

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Builds a read model for exactly one actor at one campaign day.
 * Facts acquired later are omitted; expired assessments remain visible as stale.
 */
export function createActorKnowledgeReadModel(
  entries: readonly ActorKnowledgeEntry[],
  actorId: ActorId,
  asOfDay: number
): ActorKnowledgeReadModel {
  assertNonEmptyString(actorId, "actorId");
  assertDay(asOfDay, "asOfDay");

  const normalized = normalizeActorKnowledgeEntries(entries);
  const visible = normalized
    .filter((entry) => entry.actorId === actorId && entry.knownAtDay <= asOfDay)
    .map((entry) => {
      if (
        entry.expiresAtDay !== undefined &&
        entry.expiresAtDay < asOfDay &&
        entry.status !== "unknown" &&
        entry.status !== "disputed" &&
        entry.status !== "stale"
      ) {
        return Object.freeze({ ...entry, status: "stale" as const });
      }

      return entry;
    })
    .sort((left, right) => {
      const factOrder = compareAscii(left.factId, right.factId);
      return factOrder !== 0
        ? factOrder
        : compareAscii(left.fieldId, right.fieldId);
    });

  return Object.freeze({
    actorId,
    asOfDay,
    entries: Object.freeze(visible)
  });
}
