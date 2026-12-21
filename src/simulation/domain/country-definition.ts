import {
  toCountryId,
  toTerritoryId,
  type CountryId,
  type TerritoryId
} from "./ids";

export type CountryRosterApprovalStatus = "proposed" | "approved";
export type CountryRosterClass = "un-member" | "additional-playable-proposal";

export interface PlayableCountryDefinition {
  readonly id: CountryId;
  readonly isoAlpha3: string | null;
  readonly externalCodes: readonly string[];
  readonly displayName: string;
  readonly politicalEntityType: string;
  readonly internationalStatus: string;
  readonly territoryId: TerritoryId;
  readonly rosterClass: CountryRosterClass;
  readonly sourceDocument: string;
  readonly sourceSection: string;
}

export type TerritorialEntityStatus =
  | "candidate-associated"
  | "disputed-or-dependent"
  | "special-territorial-entity"
  | "unresolved";

export type TerritorialGeometryStatus =
  | "not-imported"
  | "candidate"
  | "validated";

export interface TerritorialEntityDefinition {
  readonly id: TerritoryId;
  readonly displayName: string;
  readonly entityType: string;
  readonly status: TerritorialEntityStatus;
  readonly geometryStatus: TerritorialGeometryStatus;
  /** A scenario association only; not a legal sovereignty/ownership assertion. */
  readonly playableCountryId?: CountryId;
  readonly sourceDocument: string;
  readonly sourceSection: string;
  readonly note?: string;
}

export type RecognitionStatus =
  | "recognized"
  | "not-recognized"
  | "no-position"
  | "suspended";

export interface RecognitionRecord {
  readonly recognizingActorId: CountryId;
  readonly recognizedActorId: CountryId;
  readonly status: RecognitionStatus;
  readonly asOf: string;
  readonly sourceDocument: string;
}

export interface CountryRosterApprovalRecord {
  readonly manifestVersion: string;
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly decisionRecord: string;
  readonly rosterChecksum: string;
}

export interface CountryRosterManifest {
  readonly manifestVersion: string;
  readonly campaignEpoch: string;
  readonly approvalStatus: CountryRosterApprovalStatus;
  readonly approvalRequired: boolean;
  readonly expectedPlayableCount: number;
  readonly rosterComposition: string;
  readonly rosterChecksum: string;
  readonly sourceDocument: string;
  readonly sourceSection: string;
  readonly note?: string;
  readonly playableCountries: readonly PlayableCountryDefinition[];
  readonly approvalRecord?: CountryRosterApprovalRecord;
}

export interface TerritorialEntityManifest {
  readonly manifestVersion: string;
  readonly campaignEpoch: string;
  readonly approvalStatus: CountryRosterApprovalStatus;
  readonly geometryImportStatus: string;
  readonly sourceDocument: string;
  readonly territories: readonly TerritorialEntityDefinition[];
  readonly note?: string;
}

export interface TerritorialEntityValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly playableCountryId?: CountryId;
}

export interface CountryRosterValidationReport {
  readonly status: "valid-candidate" | "valid-approved" | "invalid";
  readonly approvalStatus: CountryRosterApprovalStatus;
  readonly playableActorCount: number;
  readonly unApprovedForProduction: boolean;
  readonly errors: readonly string[];
  readonly rosterChecksum: string;
}

export interface CountryRegistry {
  readonly countryById: ReadonlyMap<CountryId, PlayableCountryDefinition>;
  readonly countryIdByIsoAlpha3: ReadonlyMap<string, CountryId>;
  readonly territoryById: ReadonlyMap<TerritoryId, TerritorialEntityDefinition>;
  readonly recognitionByDirection: ReadonlyMap<string, RecognitionRecord>;
}

const EXPECTED_COMPOSITION =
  "193 UN Member States + Kosovo + State of Palestine + Taiwan";
const ISO_PATTERN = /^[A-Z]{3}$/;
const COUNTRY_ID_PATTERN = /^country\.[a-z0-9-]{1,120}$/;
const TERRITORY_ID_PATTERN = /^territory\.[a-z0-9-]{1,120}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown, field: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`${field} must be an array.`);
  }

  return value;
}

function asciiCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Non-cryptographic roster content fingerprint. It is only an approval-record
 * consistency check; it is not a signature, source checksum or security hash.
 */
export function calculateCountryRosterChecksum(
  entries: readonly Pick<
    PlayableCountryDefinition,
    "id" | "isoAlpha3" | "displayName" | "territoryId" | "rosterClass"
  >[]
): string {
  const canonical = [...entries]
    .sort((left, right) => asciiCompare(left.id, right.id))
    .map((entry) =>
      [
        entry.id,
        entry.isoAlpha3 ?? "",
        entry.displayName,
        entry.territoryId,
        entry.rosterClass
      ].join("\u001f")
    )
    .join("\n");

  let hash = 0xcbf29ce484222325n;
  const mask = (1n << 64n) - 1n;

  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= BigInt(canonical.charCodeAt(index));
    hash = (hash * 0x100000001b3n) & mask;
  }

  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

export function validateTerritorialEntity(
  value: unknown
): TerritorialEntityValidationResult {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze(["Territorial entity must be an object."])
    });
  }

  try {
    toTerritoryId(String(value.id ?? ""));
  } catch {
    errors.push("Territorial entity must have a stable territory ID.");
  }

  if (
    typeof value.displayName !== "string" ||
    value.displayName.trim().length === 0
  ) {
    errors.push("Territorial entity displayName is required.");
  }

  if (
    typeof value.entityType !== "string" ||
    value.entityType.trim().length === 0
  ) {
    errors.push("Territorial entity entityType is required.");
  }

  if (
    typeof value.status !== "string" ||
    value.status.trim().length === 0
  ) {
    errors.push("Territorial entity status is required.");
  }

  if (
    !["not-imported", "candidate", "validated"].includes(
      String(value.geometryStatus)
    )
  ) {
    errors.push("Territorial entity geometryStatus is invalid.");
  }

  if (
    typeof value.sourceDocument !== "string" ||
    value.sourceDocument.trim().length === 0
  ) {
    errors.push("Territorial entity sourceDocument is required.");
  }

  if (
    typeof value.sourceSection !== "string" ||
    value.sourceSection.trim().length === 0
  ) {
    errors.push("Territorial entity sourceSection is required.");
  }

  let playableCountryId: CountryId | undefined;

  if (value.playableCountryId !== undefined) {
    try {
      playableCountryId = toCountryId(String(value.playableCountryId));
    } catch {
      errors.push("Territorial entity playableCountryId is invalid.");
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    ...(playableCountryId === undefined ? {} : { playableCountryId })
  });
}

function normalizeCountry(value: unknown): PlayableCountryDefinition {
  if (!isRecord(value)) {
    throw new TypeError("Playable country entry must be an object.");
  }

  const id = toCountryId(String(value.id ?? ""));
  if (!COUNTRY_ID_PATTERN.test(id)) {
    throw new TypeError(`Country ID ${id} must use a stable country.* identifier.`);
  }

  const displayName = String(value.displayName ?? "").trim();
  const territoryId = toTerritoryId(String(value.territoryId ?? ""));
  if (!TERRITORY_ID_PATTERN.test(territoryId)) {
    throw new TypeError(`Country ${id} has an invalid territory cross-reference.`);
  }

  const isoAlpha3 =
    value.isoAlpha3 === null ? null : String(value.isoAlpha3 ?? "");

  if (displayName.length === 0) {
    throw new TypeError(`Country ${id} has no display name.`);
  }

  if (isoAlpha3 !== null && !ISO_PATTERN.test(isoAlpha3)) {
    throw new TypeError(
      `Country ${id} has invalid ISO alpha-3 cross-reference.`
    );
  }

  if (
    !Array.isArray(value.externalCodes) ||
    !value.externalCodes.every((code) => typeof code === "string")
  ) {
    throw new TypeError(`Country ${id} externalCodes must be a string array.`);
  }

  if (
    value.rosterClass !== "un-member" &&
    value.rosterClass !== "additional-playable-proposal"
  ) {
    throw new TypeError(`Country ${id} has invalid rosterClass.`);
  }

  for (const field of [
    "politicalEntityType",
    "internationalStatus",
    "sourceDocument",
    "sourceSection"
  ]) {
    if (
      typeof value[field] !== "string" ||
      value[field].trim().length === 0
    ) {
      throw new TypeError(`Country ${id} requires ${field}.`);
    }
  }

  return Object.freeze({
    id,
    isoAlpha3,
    externalCodes: Object.freeze([...value.externalCodes] as string[]),
    displayName,
    politicalEntityType: value.politicalEntityType as string,
    internationalStatus: value.internationalStatus as string,
    territoryId,
    rosterClass: value.rosterClass,
    sourceDocument: value.sourceDocument as string,
    sourceSection: value.sourceSection as string
  });
}

function normalizeTerritory(
  value: unknown
): TerritorialEntityDefinition {
  const validation = validateTerritorialEntity(value);

  if (!validation.valid || !isRecord(value)) {
    throw new TypeError(
      `Invalid territorial entity: ${validation.errors.join(" ")}`
    );
  }

  return Object.freeze({
    id: toTerritoryId(String(value.id)),
    displayName: value.displayName as string,
    entityType: value.entityType as string,
    status: value.status as TerritorialEntityStatus,
    geometryStatus: value.geometryStatus as TerritorialGeometryStatus,
    ...(validation.playableCountryId === undefined
      ? {}
      : { playableCountryId: validation.playableCountryId }),
    sourceDocument: value.sourceDocument as string,
    sourceSection: value.sourceSection as string,
    ...(typeof value.note === "string" ? { note: value.note } : {})
  });
}

function isValidApprovalRecord(
  value: unknown,
  manifestVersion: string,
  rosterChecksum: string
): value is CountryRosterApprovalRecord {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.manifestVersion === manifestVersion &&
    typeof value.approvedBy === "string" &&
    value.approvedBy.trim().length > 0 &&
    typeof value.approvedAt === "string" &&
    Number.isFinite(Date.parse(value.approvedAt)) &&
    typeof value.decisionRecord === "string" &&
    value.decisionRecord.trim().length > 0 &&
    value.rosterChecksum === rosterChecksum
  );
}

export function validateCountryRoster(
  manifestValue: unknown,
  territorialManifestValue: unknown
): CountryRosterValidationReport {
  if (!isRecord(manifestValue)) {
    throw new TypeError("Country roster manifest must be an object.");
  }

  if (!isRecord(territorialManifestValue)) {
    throw new TypeError("Territorial manifest must be an object.");
  }

  const errors: string[] = [];
  const rawCountries = asArray(
    manifestValue.playableCountries,
    "playableCountries"
  );
  const rawTerritories = asArray(
    territorialManifestValue.territories,
    "territories"
  );

  const countries = rawCountries.map(normalizeCountry);
  const territories = rawTerritories.map(normalizeTerritory);

  if (
    manifestValue.manifestVersion !== "campaign-2025-candidate-v1"
  ) {
    errors.push("Unexpected candidate manifest version.");
  }

  if (manifestValue.campaignEpoch !== "2025-01-01T00:00:00.000Z") {
    errors.push("Country roster must use the 2025-01-01 UTC baseline epoch.");
  }

  if (manifestValue.expectedPlayableCount !== 196 || countries.length !== 196) {
    errors.push("Candidate roster must contain exactly 196 playable actors.");
  }

  if (manifestValue.rosterComposition !== EXPECTED_COMPOSITION) {
    errors.push(
      "Candidate roster composition does not match the documented 193+3 proposal."
    );
  }

  if (
    manifestValue.approvalStatus !== "proposed" &&
    manifestValue.approvalStatus !== "approved"
  ) {
    errors.push("Country roster approvalStatus is invalid.");
  }

  if (typeof manifestValue.approvalRequired !== "boolean") {
    errors.push("Country roster approvalRequired must be boolean.");
  }

  const countryIds = new Set<string>();
  const isoCodes = new Set<string>();
  const territoryIds = new Set<string>();

  for (const territory of territories) {
    if (territoryIds.has(territory.id)) {
      errors.push(`Duplicate territory ID: ${territory.id}.`);
    }
    territoryIds.add(territory.id);
  }

  for (const country of countries) {
    if (countryIds.has(country.id)) {
      errors.push(`Duplicate CountryId: ${country.id}.`);
    }
    countryIds.add(country.id);

    if (country.isoAlpha3) {
      if (isoCodes.has(country.isoAlpha3)) {
        errors.push(
          `Duplicate ISO alpha-3 cross-reference: ${country.isoAlpha3}.`
        );
      }
      isoCodes.add(country.isoAlpha3);
    }

    if (!territoryIds.has(country.territoryId)) {
      errors.push(
        `Country ${country.id} references missing territory ${country.territoryId}.`
      );
    }
  }

  const unMembers = countries.filter(
    (country) => country.rosterClass === "un-member"
  );
  const additional = countries.filter(
    (country) => country.rosterClass === "additional-playable-proposal"
  );

  if (unMembers.length !== 193 || additional.length !== 3) {
    errors.push(
      "Candidate roster must contain 193 UN members and three additional playable proposals."
    );
  }

  const expectedAdditional = new Set([
    "country.kos",
    "country.pse",
    "country.twn"
  ]);

  if (
    additional.some((country) => !expectedAdditional.has(country.id)) ||
    [...expectedAdditional].some((id) => !countryIds.has(id))
  ) {
    errors.push(
      "The three additional playable proposals must be Kosovo, Palestine and Taiwan."
    );
  }

  const kosovo = countries.find((country) => country.id === "country.kos");
  if (
    kosovo &&
    (kosovo.isoAlpha3 !== null || !kosovo.externalCodes.includes("XKX"))
  ) {
    errors.push(
      "XKX is a user-assigned cross-reference and must not be stored as ISO alpha-3."
    );
  }

  const computedChecksum = calculateCountryRosterChecksum(countries);
  if (manifestValue.rosterChecksum !== computedChecksum) {
    errors.push("Country roster checksum does not match manifest content.");
  }

  const approved = manifestValue.approvalStatus === "approved";

  if (
    approved &&
    (manifestValue.approvalRequired !== false ||
      !isValidApprovalRecord(
        manifestValue.approvalRecord,
        String(manifestValue.manifestVersion),
        computedChecksum
      ))
  ) {
    errors.push(
      "Approved roster requires a matching owner approval record and approvalRequired=false."
    );
  }

  if (
    !approved &&
    (manifestValue.approvalRequired !== true ||
      manifestValue.approvalRecord !== undefined)
  ) {
    errors.push(
      "Proposed roster must remain approval-required and cannot carry a production approval record."
    );
  }

  return Object.freeze({
    status:
      errors.length > 0
        ? "invalid"
        : approved
          ? "valid-approved"
          : "valid-candidate",
    approvalStatus: manifestValue.approvalStatus as CountryRosterApprovalStatus,
    playableActorCount: countries.length,
    unApprovedForProduction: !approved,
    errors: Object.freeze(errors),
    rosterChecksum: computedChecksum
  });
}

function pairKey(
  recognizingActorId: CountryId,
  recognizedActorId: CountryId
): string {
  return `${recognizingActorId}\u001f${recognizedActorId}`;
}

export function createCountryRegistry(
  manifestValue: unknown,
  territorialManifestValue: unknown,
  recognitionRecords: readonly RecognitionRecord[] = []
): CountryRegistry {
  const report = validateCountryRoster(
    manifestValue,
    territorialManifestValue
  );

  if (report.status === "invalid") {
    throw new TypeError(
      `Cannot construct country registry: ${report.errors.join(" ")}`
    );
  }

  if (!isRecord(manifestValue) || !isRecord(territorialManifestValue)) {
    throw new TypeError("Country and territorial manifests must be objects.");
  }

  const countryById = new Map<CountryId, PlayableCountryDefinition>();
  const countryIdByIsoAlpha3 = new Map<string, CountryId>();
  const territoryById = new Map<TerritoryId, TerritorialEntityDefinition>();

  for (const rawCountry of asArray(
    manifestValue.playableCountries,
    "playableCountries"
  )) {
    const country = normalizeCountry(rawCountry);
    countryById.set(country.id, country);

    if (country.isoAlpha3) {
      countryIdByIsoAlpha3.set(country.isoAlpha3, country.id);
    }
  }

  for (const rawTerritory of asArray(
    territorialManifestValue.territories,
    "territories"
  )) {
    const territory = normalizeTerritory(rawTerritory);
    territoryById.set(territory.id, territory);
  }

  const recognitionByDirection = new Map<string, RecognitionRecord>();

  for (const record of recognitionRecords) {
    if (
      !countryById.has(record.recognizingActorId) ||
      !countryById.has(record.recognizedActorId)
    ) {
      throw new TypeError(
        "Recognition record references an actor outside this playable country roster."
      );
    }

    if (record.recognizingActorId === record.recognizedActorId) {
      throw new TypeError(
        "An actor cannot create a bilateral recognition record for itself."
      );
    }

    if (
      !Number.isFinite(Date.parse(record.asOf)) ||
      record.sourceDocument.trim().length === 0
    ) {
      throw new TypeError(
        "Recognition record requires an asOf date and source document."
      );
    }

    const key = pairKey(
      record.recognizingActorId,
      record.recognizedActorId
    );

    if (recognitionByDirection.has(key)) {
      throw new TypeError("Duplicate directional recognition record.");
    }

    recognitionByDirection.set(key, Object.freeze({ ...record }));
  }

  return Object.freeze({
    countryById,
    countryIdByIsoAlpha3,
    territoryById,
    recognitionByDirection
  });
}

export function getRecognitionStatus(
  registry: CountryRegistry,
  recognizingActorId: CountryId,
  recognizedActorId: CountryId
): RecognitionStatus | "no-record" {
  return (
    registry.recognitionByDirection.get(
      pairKey(recognizingActorId, recognizedActorId)
    )?.status ?? "no-record"
  );
}

export function assertCountryRosterActivationApproved(
  manifestValue: unknown,
  approval?: CountryRosterApprovalRecord
): void {
  if (!isRecord(manifestValue)) {
    throw new TypeError("Country roster manifest must be an object.");
  }

  if (!approval) {
    throw new Error(
      "Owner approval record is required before production activation."
    );
  }

  if (approval.rosterChecksum !== manifestValue.rosterChecksum) {
    throw new Error(
      "Approval checksum does not match the candidate roster checksum."
    );
  }

  if (approval.manifestVersion !== manifestValue.manifestVersion) {
    throw new Error(
      "Approval manifest version does not match the candidate roster."
    );
  }

  if (
    !approval.approvedBy.trim() ||
    !approval.decisionRecord.trim() ||
    !Number.isFinite(Date.parse(approval.approvedAt))
  ) {
    throw new Error("Approval record is incomplete.");
  }

  if (
    manifestValue.approvalStatus !== "approved" ||
    manifestValue.approvalRequired !== false
  ) {
    throw new Error(
      "Roster is still proposed and has not been approved for production."
    );
  }
}
