export const SAVE_FORMAT_ID = "strategy-of-the-times-save" as const;

export interface SavePayload {
  readonly worldState: Readonly<Record<string, unknown>>;
  readonly events: readonly unknown[];
  readonly commandHistory: readonly unknown[];
  readonly actorKnowledge: readonly unknown[];
}

export interface SaveEnvelope {
  readonly format: typeof SAVE_FORMAT_ID;
  readonly schemaVersion: number;
  readonly campaignId: string;
  readonly savedAt: string;
  readonly engineVersion: string;
  readonly rulesetVersion: string;
  readonly worldBaselineVersion: string;
  readonly contentVersion: string;
  readonly day: number;
  readonly revision: number;
  readonly stateHash: string;
  readonly payload: SavePayload;
}

export interface SaveCompatibility {
  readonly engineVersion: string;
  readonly rulesetVersion: string;
  readonly worldBaselineVersion: string;
  readonly contentVersion: string;
}

export interface SaveValidationReport {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export interface SaveMigration {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly migratePayload: (
    payload: Readonly<Record<string, unknown>>
  ) => Readonly<Record<string, unknown>>;
}

export class SaveFormatError extends Error {
  readonly errors: readonly string[];

  constructor(message: string, errors: readonly string[] = []) {
    super(message);
    this.name = "SaveFormatError";
    this.errors = Object.freeze([...errors]);
  }
}

export class SaveCompatibilityError extends Error {
  readonly mismatches: readonly string[];

  constructor(mismatches: readonly string[]) {
    super(`Save is incompatible with this runtime: ${mismatches.join(", ")}`);
    this.name = "SaveCompatibilityError";
    this.mismatches = Object.freeze([...mismatches]);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function validateSerializableValue(
  value: unknown,
  path: string,
  ancestors: Set<object>,
  errors: string[]
): void {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      errors.push(`non-finite-number:${path}`);
    }
    return;
  }

  if (
    value === undefined ||
    typeof value === "function" ||
    typeof value === "symbol"
  ) {
    errors.push(`unsupported-value:${path}`);
    return;
  }

  if (typeof value !== "object") {
    errors.push(`unsupported-value:${path}`);
    return;
  }

  if (ancestors.has(value)) {
    errors.push(`cyclic-value:${path}`);
    return;
  }

  if (value instanceof Map || value instanceof Set || value instanceof Date) {
    errors.push(`unsupported-container:${path}`);
    return;
  }

  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) {
    errors.push(`non-plain-object:${path}`);
    return;
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        validateSerializableValue(item, `${path}[${index}]`, ancestors, errors)
      );
    } else {
      for (const [key, nested] of Object.entries(value)) {
        validateSerializableValue(nested, `${path}.${key}`, ancestors, errors);
      }
    }
  } finally {
    ancestors.delete(value);
  }
}

export function validateSaveEnvelope(value: unknown): SaveValidationReport {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze(["save-envelope-must-be-an-object"])
    });
  }

  if (value.format !== SAVE_FORMAT_ID) {
    errors.push("unsupported-save-format");
  }
  if (!isNonNegativeSafeInteger(value.schemaVersion) || value.schemaVersion < 1) {
    errors.push("invalid-save-schema-version");
  }

  for (const field of [
    "campaignId",
    "savedAt",
    "engineVersion",
    "rulesetVersion",
    "worldBaselineVersion",
    "contentVersion",
    "stateHash"
  ]) {
    if (!isNonEmptyString(value[field])) {
      errors.push(`missing-or-invalid-${field}`);
    }
  }

  if (
    typeof value.savedAt === "string" &&
    !Number.isFinite(Date.parse(value.savedAt))
  ) {
    errors.push("invalid-save-timestamp");
  }
  if (!isNonNegativeSafeInteger(value.day)) {
    errors.push("invalid-campaign-day");
  }
  if (!isNonNegativeSafeInteger(value.revision)) {
    errors.push("invalid-campaign-revision");
  }

  if (!isRecord(value.payload)) {
    errors.push("save-payload-must-be-an-object");
  } else {
    if (!isRecord(value.payload.worldState)) {
      errors.push("save-world-state-must-be-an-object");
    }
    for (const field of ["events", "commandHistory", "actorKnowledge"]) {
      if (!Array.isArray(value.payload[field])) {
        errors.push(`save-payload-${field}-must-be-an-array`);
      }
    }
    validateSerializableValue(value.payload, "payload", new Set<object>(), errors);
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
}

function encodeBigIntTaggedJson(value: unknown): string {
  return JSON.stringify(value, (_key, nested: unknown) => {
    if (typeof nested === "bigint") {
      return { $bigint: nested.toString(10) };
    }
    return nested;
  });
}

function reviveBigIntTaggedJson(_key: string, value: unknown): unknown {
  if (!isRecord(value) || !("$bigint" in value)) {
    return value;
  }

  if (
    Object.keys(value).length !== 1 ||
    typeof value.$bigint !== "string" ||
    !/^-?\d+$/.test(value.$bigint)
  ) {
    throw new TypeError("Invalid bigint tag in save JSON.");
  }

  return BigInt(value.$bigint);
}

export function serializeSaveEnvelope(envelope: SaveEnvelope): string {
  const report = validateSaveEnvelope(envelope);
  if (!report.valid) {
    throw new SaveFormatError(
      `Cannot serialize invalid save envelope: ${report.errors.join(", ")}`,
      report.errors
    );
  }

  try {
    return encodeBigIntTaggedJson(envelope);
  } catch (error) {
    throw new SaveFormatError(
      `Save serialization failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

export function deserializeSaveEnvelope(
  serialized: string,
  compatibility?: SaveCompatibility
): SaveEnvelope {
  if (typeof serialized !== "string" || serialized.length === 0) {
    throw new SaveFormatError("Serialized save must be a non-empty string.");
  }
  if (serialized.length > 50_000_000) {
    throw new SaveFormatError("Serialized save exceeds the 50 MB safety limit.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized, reviveBigIntTaggedJson) as unknown;
  } catch (error) {
    throw new SaveFormatError(
      `Save JSON is corrupt: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  const report = validateSaveEnvelope(parsed);
  if (!report.valid) {
    throw new SaveFormatError(
      `Save envelope is invalid: ${report.errors.join(", ")}`,
      report.errors
    );
  }

  if (compatibility) {
    const mismatches: string[] = [];
    if (parsed.engineVersion !== compatibility.engineVersion) {
      mismatches.push("engine");
    }
    if (parsed.rulesetVersion !== compatibility.rulesetVersion) {
      mismatches.push("ruleset");
    }
    if (parsed.worldBaselineVersion !== compatibility.worldBaselineVersion) {
      mismatches.push("world-baseline");
    }
    if (parsed.contentVersion !== compatibility.contentVersion) {
      mismatches.push("content");
    }
    if (mismatches.length > 0) {
      throw new SaveCompatibilityError(mismatches);
    }
  }

  return parsed as unknown as SaveEnvelope;
}

function cloneSaveValue(value: unknown): unknown {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(cloneSaveValue);
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, cloneSaveValue(nested)])
    );
  }
  throw new SaveFormatError("Save migration encountered an unsupported value.");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value as Record<string, unknown>)) {
      deepFreeze(nested);
    }
  }
  return value;
}

/** Applies a contiguous pure migration chain and never mutates the input envelope. */
export function migrateSaveEnvelope(
  envelope: SaveEnvelope,
  targetSchemaVersion: number,
  migrations: readonly SaveMigration[]
): SaveEnvelope {
  const initialReport = validateSaveEnvelope(envelope);
  if (!initialReport.valid) {
    throw new SaveFormatError(
      `Cannot migrate invalid save: ${initialReport.errors.join(", ")}`,
      initialReport.errors
    );
  }

  if (
    !Number.isSafeInteger(targetSchemaVersion) ||
    targetSchemaVersion < envelope.schemaVersion
  ) {
    throw new RangeError("Target save schema version must be an integer >= current version.");
  }

  const migrationByVersion = new Map<number, SaveMigration>();
  for (const migration of migrations) {
    if (
      !Number.isSafeInteger(migration.fromVersion) ||
      !Number.isSafeInteger(migration.toVersion) ||
      migration.fromVersion < 1 ||
      migration.toVersion !== migration.fromVersion + 1
    ) {
      throw new SaveFormatError("Save migrations must advance exactly one schema version.");
    }
    if (migrationByVersion.has(migration.fromVersion)) {
      throw new SaveFormatError(
        `Duplicate save migration from version ${migration.fromVersion}.`
      );
    }
    migrationByVersion.set(migration.fromVersion, migration);
  }

  let current = {
    ...envelope,
    payload: cloneSaveValue(envelope.payload) as SavePayload
  };

  while (current.schemaVersion < targetSchemaVersion) {
    const migration = migrationByVersion.get(current.schemaVersion);
    if (!migration) {
      throw new SaveFormatError(
        `Missing save migration from schema version ${current.schemaVersion}.`
      );
    }

    const readOnlyPayload = deepFreeze(
      cloneSaveValue(current.payload) as Readonly<Record<string, unknown>>
    );
    const migratedPayload = migration.migratePayload(readOnlyPayload);
    if (!isRecord(migratedPayload)) {
      throw new SaveFormatError("Save migration must return a payload object.");
    }

    current = {
      ...current,
      schemaVersion: migration.toVersion,
      payload: cloneSaveValue(migratedPayload) as SavePayload
    };
  }

  const finalReport = validateSaveEnvelope(current);
  if (!finalReport.valid) {
    throw new SaveFormatError(
      `Migrated save is invalid: ${finalReport.errors.join(", ")}`,
      finalReport.errors
    );
  }

  return Object.freeze({
    ...current,
    payload: deepFreeze(current.payload)
  });
}
