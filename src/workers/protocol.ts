export const WORKER_PROTOCOL_VERSION = 1 as const;
export const MAX_ADVANCE_TICKS_PER_REQUEST = 3_650;

export type KnowledgeStatus =
  | "known"
  | "estimated"
  | "unknown"
  | "disputed"
  | "stale";

export interface ActorKnownFact {
  readonly factId: string;
  readonly value: unknown;
  readonly unit?: string;
  readonly status: KnowledgeStatus;
  readonly confidence?: number;
  readonly sourceVersion?: string;
}

export interface WorkerSnapshot {
  readonly campaignId: string;
  readonly actorId: string;
  readonly asOfDay: number;
  readonly revision: number;
  readonly visibility: "actor-scoped";
  readonly knownFacts: readonly ActorKnownFact[];
}

interface WorkerRequestBase {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
}

export interface InitCampaignRequest extends WorkerRequestBase {
  readonly type: "INIT_CAMPAIGN";
  readonly scenarioId: string;
  readonly seed: string;
  readonly rulesetVersion: string;
  readonly worldBaselineVersion: string;
  readonly contentVersion: string;
  readonly actorId: string;
}

export interface SubmitCommandRequest extends WorkerRequestBase {
  readonly type: "SUBMIT_COMMAND";
  readonly campaignId: string;
  readonly expectedRevision: number;
  readonly commandId: string;
  readonly idempotencyKey: string;
  readonly command: Readonly<Record<string, unknown>>;
}

export interface AdvanceTicksRequest extends WorkerRequestBase {
  readonly type: "ADVANCE_TICKS";
  readonly campaignId: string;
  readonly expectedRevision: number;
  readonly ticks: number;
}

export interface PauseRequest extends WorkerRequestBase {
  readonly type: "PAUSE";
  readonly campaignId: string;
}

export interface GetSnapshotRequest extends WorkerRequestBase {
  readonly type: "GET_SNAPSHOT";
  readonly campaignId: string;
  readonly actorId: string;
  readonly asOfDay: number;
}

export interface ExportSaveRequest extends WorkerRequestBase {
  readonly type: "EXPORT_SAVE";
  readonly campaignId: string;
  readonly expectedRevision: number;
}

export interface ImportSaveRequest extends WorkerRequestBase {
  readonly type: "IMPORT_SAVE";
  readonly saveEnvelope: unknown;
}

export type WorkerRequest =
  | InitCampaignRequest
  | SubmitCommandRequest
  | AdvanceTicksRequest
  | PauseRequest
  | GetSnapshotRequest
  | ExportSaveRequest
  | ImportSaveRequest;

export type WorkerErrorCode =
  | "INVALID_REQUEST"
  | "UNSUPPORTED_PROTOCOL_VERSION"
  | "NO_ACTIVE_CAMPAIGN"
  | "CAMPAIGN_MISMATCH"
  | "STALE_REVISION"
  | "INVALID_COMMAND"
  | "TICK_FAILED"
  | "SAVE_INVALID"
  | "SAVE_INCOMPATIBLE"
  | "PERSISTENCE_FAILED"
  | "INTERNAL_ERROR";

interface WorkerResponseBase {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
}

export interface WorkerReadyResponse extends WorkerResponseBase {
  readonly type: "READY";
  readonly campaignId: string;
  readonly revision: number;
}

export interface WorkerCommandResultResponse extends WorkerResponseBase {
  readonly type: "COMMAND_RESULT";
  readonly campaignId: string;
  readonly accepted: boolean;
  readonly revision: number;
  readonly effectiveDay?: number;
  readonly rejectionCode?: string;
}

export interface WorkerTickProgressResponse extends WorkerResponseBase {
  readonly type: "TICK_PROGRESS";
  readonly campaignId: string;
  readonly day: number;
  readonly revision: number;
  readonly completedTicks: number;
  readonly totalTicks: number;
}

export interface WorkerSnapshotResponse extends WorkerResponseBase {
  readonly type: "SNAPSHOT";
  readonly snapshot: WorkerSnapshot;
}

export interface WorkerSaveDataResponse extends WorkerResponseBase {
  readonly type: "SAVE_DATA";
  readonly campaignId: string;
  readonly revision: number;
  readonly saveEnvelope: unknown;
}

export interface WorkerEngineErrorResponse extends WorkerResponseBase {
  readonly type: "ENGINE_ERROR";
  readonly campaignId?: string;
  readonly code: WorkerErrorCode;
  readonly message: string;
  readonly retriable: boolean;
}

export interface WorkerPausedResponse extends WorkerResponseBase {
  readonly type: "PAUSED";
  readonly campaignId: string;
  readonly revision: number;
}

export type WorkerResponse =
  | WorkerReadyResponse
  | WorkerCommandResultResponse
  | WorkerTickProgressResponse
  | WorkerSnapshotResponse
  | WorkerSaveDataResponse
  | WorkerEngineErrorResponse
  | WorkerPausedResponse;

export type SnapshotFreshness =
  | "accept"
  | "stale"
  | "wrong-campaign"
  | "wrong-actor";

export class WorkerProtocolError extends TypeError {
  readonly code: WorkerErrorCode;

  constructor(message: string, code: WorkerErrorCode = "INVALID_REQUEST") {
    super(message);
    this.name = "WorkerProtocolError";
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNonEmptyString(
  value: unknown,
  field: string
): asserts value is string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > 256
  ) {
    throw new WorkerProtocolError(`${field} must be a non-empty string.`);
  }
}

function requireNonNegativeInteger(
  value: unknown,
  field: string
): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new WorkerProtocolError(`${field} must be a non-negative safe integer.`);
  }
}

function validateSnapshot(value: unknown): WorkerSnapshot {
  if (!isRecord(value)) {
    throw new WorkerProtocolError("Snapshot must be an object.");
  }

  for (const forbidden of ["worldState", "worldBaseline", "omniscientState", "rawState"]) {
    if (forbidden in value) {
      throw new WorkerProtocolError(
        "Raw WorldState and WorldBaseline are never allowed in an actor snapshot."
      );
    }
  }

  requireNonEmptyString(value.campaignId, "snapshot.campaignId");
  requireNonEmptyString(value.actorId, "snapshot.actorId");
  requireNonNegativeInteger(value.asOfDay, "snapshot.asOfDay");
  requireNonNegativeInteger(value.revision, "snapshot.revision");

  if (value.visibility !== "actor-scoped") {
    throw new WorkerProtocolError(
      "Snapshot visibility must be explicitly actor-scoped."
    );
  }
  if (!Array.isArray(value.knownFacts)) {
    throw new WorkerProtocolError("Snapshot knownFacts must be an array.");
  }

  const knownFacts = value.knownFacts.map((rawFact, index) => {
    if (!isRecord(rawFact)) {
      throw new WorkerProtocolError(`knownFacts[${index}] must be an object.`);
    }

    requireNonEmptyString(rawFact.factId, `knownFacts[${index}].factId`);
    if (
      !["known", "estimated", "unknown", "disputed", "stale"].includes(
        String(rawFact.status)
      )
    ) {
      throw new WorkerProtocolError(
        `knownFacts[${index}].status is invalid.`
      );
    }
    if (
      rawFact.confidence !== undefined &&
      (typeof rawFact.confidence !== "number" ||
        !Number.isFinite(rawFact.confidence) ||
        rawFact.confidence < 0 ||
        rawFact.confidence > 1)
    ) {
      throw new WorkerProtocolError(
        `knownFacts[${index}].confidence must be in [0, 1].`
      );
    }

    return Object.freeze({
      factId: rawFact.factId,
      value: rawFact.value,
      ...(typeof rawFact.unit === "string" ? { unit: rawFact.unit } : {}),
      status: rawFact.status as KnowledgeStatus,
      ...(typeof rawFact.confidence === "number"
        ? { confidence: rawFact.confidence }
        : {}),
      ...(typeof rawFact.sourceVersion === "string"
        ? { sourceVersion: rawFact.sourceVersion }
        : {})
    });
  });

  return Object.freeze({
    campaignId: value.campaignId,
    actorId: value.actorId,
    asOfDay: value.asOfDay,
    revision: value.revision,
    visibility: "actor-scoped",
    knownFacts: Object.freeze(knownFacts)
  });
}

export function parseWorkerRequest(value: unknown): WorkerRequest {
  if (!isRecord(value)) {
    throw new WorkerProtocolError("Worker request must be an object.");
  }

  if (value.protocolVersion !== WORKER_PROTOCOL_VERSION) {
    throw new WorkerProtocolError(
      "Worker request protocol version is unsupported.",
      "UNSUPPORTED_PROTOCOL_VERSION"
    );
  }

  requireNonEmptyString(value.requestId, "requestId");

  const base = {
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId: value.requestId
  } as const;

  switch (value.type) {
    case "INIT_CAMPAIGN": {
      requireNonEmptyString(value.scenarioId, "scenarioId");
      requireNonEmptyString(value.seed, "seed");
      if (!/^-?\d+$/.test(value.seed)) {
        throw new WorkerProtocolError("seed must be a base-10 integer string.");
      }
      requireNonEmptyString(value.rulesetVersion, "rulesetVersion");
      requireNonEmptyString(value.worldBaselineVersion, "worldBaselineVersion");
      requireNonEmptyString(value.contentVersion, "contentVersion");
      requireNonEmptyString(value.actorId, "actorId");
      return Object.freeze({
        ...base,
        type: "INIT_CAMPAIGN",
        scenarioId: value.scenarioId,
        seed: value.seed,
        rulesetVersion: value.rulesetVersion,
        worldBaselineVersion: value.worldBaselineVersion,
        contentVersion: value.contentVersion,
        actorId: value.actorId
      });
    }

    case "SUBMIT_COMMAND": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.expectedRevision, "expectedRevision");
      requireNonEmptyString(value.commandId, "commandId");
      requireNonEmptyString(value.idempotencyKey, "idempotencyKey");
      if (!isRecord(value.command)) {
        throw new WorkerProtocolError("command must be a discriminated object.");
      }
      return Object.freeze({
        ...base,
        type: "SUBMIT_COMMAND",
        campaignId: value.campaignId,
        expectedRevision: value.expectedRevision,
        commandId: value.commandId,
        idempotencyKey: value.idempotencyKey,
        command: Object.freeze({ ...value.command })
      });
    }

    case "ADVANCE_TICKS": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.expectedRevision, "expectedRevision");
      if (
        !Number.isSafeInteger(value.ticks) ||
        (value.ticks as number) < 1 ||
        (value.ticks as number) > MAX_ADVANCE_TICKS_PER_REQUEST
      ) {
        throw new WorkerProtocolError(
          `ticks must be an integer in [1, ${MAX_ADVANCE_TICKS_PER_REQUEST}].`
        );
      }
      return Object.freeze({
        ...base,
        type: "ADVANCE_TICKS",
        campaignId: value.campaignId,
        expectedRevision: value.expectedRevision,
        ticks: value.ticks as number
      });
    }

    case "PAUSE": {
      requireNonEmptyString(value.campaignId, "campaignId");
      return Object.freeze({
        ...base,
        type: "PAUSE",
        campaignId: value.campaignId
      });
    }

    case "GET_SNAPSHOT": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonEmptyString(value.actorId, "actorId");
      requireNonNegativeInteger(value.asOfDay, "asOfDay");
      return Object.freeze({
        ...base,
        type: "GET_SNAPSHOT",
        campaignId: value.campaignId,
        actorId: value.actorId,
        asOfDay: value.asOfDay
      });
    }

    case "EXPORT_SAVE": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.expectedRevision, "expectedRevision");
      return Object.freeze({
        ...base,
        type: "EXPORT_SAVE",
        campaignId: value.campaignId,
        expectedRevision: value.expectedRevision
      });
    }

    case "IMPORT_SAVE": {
      if (!("saveEnvelope" in value) || !isRecord(value.saveEnvelope)) {
        throw new WorkerProtocolError("saveEnvelope must be an object.");
      }
      return Object.freeze({
        ...base,
        type: "IMPORT_SAVE",
        saveEnvelope: Object.freeze({ ...value.saveEnvelope })
      });
    }

    default:
      throw new WorkerProtocolError("Worker request type is not supported.");
  }
}

export function parseWorkerResponse(value: unknown): WorkerResponse {
  if (!isRecord(value)) {
    throw new WorkerProtocolError("Worker response must be an object.");
  }
  if (value.protocolVersion !== WORKER_PROTOCOL_VERSION) {
    throw new WorkerProtocolError(
      "Worker response protocol version is unsupported.",
      "UNSUPPORTED_PROTOCOL_VERSION"
    );
  }
  requireNonEmptyString(value.requestId, "requestId");

  const base = {
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId: value.requestId
  } as const;

  switch (value.type) {
    case "READY":
    case "PAUSED": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.revision, "revision");
      return Object.freeze({
        ...base,
        type: value.type,
        campaignId: value.campaignId,
        revision: value.revision
      });
    }

    case "COMMAND_RESULT": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.revision, "revision");
      if (typeof value.accepted !== "boolean") {
        throw new WorkerProtocolError("accepted must be boolean.");
      }
      if (
        value.effectiveDay !== undefined &&
        (!Number.isSafeInteger(value.effectiveDay) ||
          (value.effectiveDay as number) < 0)
      ) {
        throw new WorkerProtocolError("effectiveDay must be a non-negative integer.");
      }
      if (
        !value.accepted &&
        (typeof value.rejectionCode !== "string" ||
          value.rejectionCode.trim().length === 0)
      ) {
        throw new WorkerProtocolError(
          "Rejected command result must have a stable rejectionCode."
        );
      }
      return Object.freeze({
        ...base,
        type: "COMMAND_RESULT",
        campaignId: value.campaignId,
        accepted: value.accepted,
        revision: value.revision,
        ...(typeof value.effectiveDay === "number"
          ? { effectiveDay: value.effectiveDay }
          : {}),
        ...(typeof value.rejectionCode === "string"
          ? { rejectionCode: value.rejectionCode }
          : {})
      });
    }

    case "TICK_PROGRESS": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.day, "day");
      requireNonNegativeInteger(value.revision, "revision");
      requireNonNegativeInteger(value.completedTicks, "completedTicks");
      if (
        !Number.isSafeInteger(value.totalTicks) ||
        (value.totalTicks as number) < 1 ||
        (value.completedTicks as number) > (value.totalTicks as number)
      ) {
        throw new WorkerProtocolError("Tick progress counters are invalid.");
      }
      return Object.freeze({
        ...base,
        type: "TICK_PROGRESS",
        campaignId: value.campaignId,
        day: value.day,
        revision: value.revision,
        completedTicks: value.completedTicks,
        totalTicks: value.totalTicks as number
      });
    }

    case "SNAPSHOT": {
      const snapshot = validateSnapshot(value.snapshot);
      return Object.freeze({ ...base, type: "SNAPSHOT", snapshot });
    }

    case "SAVE_DATA": {
      requireNonEmptyString(value.campaignId, "campaignId");
      requireNonNegativeInteger(value.revision, "revision");
      if (!isRecord(value.saveEnvelope)) {
        throw new WorkerProtocolError("saveEnvelope must be an object.");
      }
      return Object.freeze({
        ...base,
        type: "SAVE_DATA",
        campaignId: value.campaignId,
        revision: value.revision,
        saveEnvelope: Object.freeze({ ...value.saveEnvelope })
      });
    }

    case "ENGINE_ERROR": {
      const codes = new Set<WorkerErrorCode>([
        "INVALID_REQUEST",
        "UNSUPPORTED_PROTOCOL_VERSION",
        "NO_ACTIVE_CAMPAIGN",
        "CAMPAIGN_MISMATCH",
        "STALE_REVISION",
        "INVALID_COMMAND",
        "TICK_FAILED",
        "SAVE_INVALID",
        "SAVE_INCOMPATIBLE",
        "PERSISTENCE_FAILED",
        "INTERNAL_ERROR"
      ]);
      if (!codes.has(value.code as WorkerErrorCode)) {
        throw new WorkerProtocolError("Engine error code is not recognized.");
      }
      requireNonEmptyString(value.message, "message");
      if (typeof value.retriable !== "boolean") {
        throw new WorkerProtocolError("retriable must be boolean.");
      }
      if (value.campaignId !== undefined) {
        requireNonEmptyString(value.campaignId, "campaignId");
      }
      return Object.freeze({
        ...base,
        type: "ENGINE_ERROR",
        ...(typeof value.campaignId === "string"
          ? { campaignId: value.campaignId }
          : {}),
        code: value.code as WorkerErrorCode,
        message: value.message,
        retriable: value.retriable
      });
    }

    default:
      throw new WorkerProtocolError("Worker response type is not supported.");
  }
}

export function compareSnapshotFreshness(
  current: WorkerSnapshot,
  incoming: WorkerSnapshot
): SnapshotFreshness {
  if (current.campaignId !== incoming.campaignId) {
    return "wrong-campaign";
  }
  if (current.actorId !== incoming.actorId) {
    return "wrong-actor";
  }
  if (incoming.revision <= current.revision) {
    return "stale";
  }
  if (incoming.asOfDay < current.asOfDay) {
    return "stale";
  }
  return "accept";
}
