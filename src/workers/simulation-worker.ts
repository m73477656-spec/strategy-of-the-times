
import {
  createCampaign,
  advanceDays,
  getSnapshot,
  submitCommand,
  type CampaignSession
} from "../simulation";
import {
  deserializeRngState,
  type RngState
} from "../simulation/core/rng";
import type { GameCommand } from "../simulation/core/commands";
import type { SimulationSystem } from "../simulation/core/scheduler";
import {
  toActorId,
  toCampaignId,
  toCommandId,
  toCountryId,
  toEventId,
  toIdempotencyKey,
  toProvinceId,
  toTreatyId,
  toUnitId,
  toWarId
} from "../simulation/domain/ids";
import type { ActorKnowledgeEntry } from "../simulation/domain/actor-knowledge";
import type { WorldState } from "../simulation/domain/world-state";
import type {
  CampaignBootstrap,
  SerializedActorKnowledgeEntry,
  SerializedSetTaxRateCommand,
  SimulationWorkerRequest,
  SimulationWorkerResponse,
  WorkerErrorCode
} from "./worker-protocol";

export interface SimulationWorkerPort {
  addEventListener(
    type: "message",
    listener: (event: { readonly data: SimulationWorkerRequest }) => void
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: { readonly data: SimulationWorkerRequest }) => void
  ): void;
  postMessage(message: SimulationWorkerResponse): void;
}

export interface SimulationWorkerOptions {
  readonly systems?: readonly SimulationSystem<
    unknown,
    unknown,
    unknown,
    unknown,
    unknown
  >[];
  readonly yieldControl?: () => Promise<void>;
  readonly maxTicksPerRequest?: number;
}

interface WorkerRuntime {
  readonly session: CampaignSession;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value
  ) {
    throw new TypeError(`${field} must be a non-empty string.`);
  }

  return value;
}

function requireNonNegativeSafeInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new TypeError(`${field} must be a non-negative safe integer.`);
  }

  return value as number;
}

function readEntries<K extends string, V>(
  value: unknown,
  field: string,
  convertId: (id: string) => K
): ReadonlyMap<K, V> {
  if (value === undefined) {
    return new Map<K, V>();
  }

  if (!Array.isArray(value)) {
    throw new TypeError(`${field} must be an array of [id, value] pairs.`);
  }

  const result = new Map<K, V>();

  for (const [index, entry] of value.entries()) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== "string"
    ) {
      throw new TypeError(`${field}[${index}] must be a two-element [id, value] pair.`);
    }

    const id = convertId(entry[0]);

    if (result.has(id)) {
      throw new TypeError(`${field} contains duplicate identifier ${entry[0]}.`);
    }

    result.set(id, entry[1] as V);
  }

  return result;
}

function readRngEntries(value: unknown): ReadonlyMap<string, RngState> {
  if (value === undefined) {
    return new Map<string, RngState>();
  }

  if (!Array.isArray(value)) {
    throw new TypeError("rngStreams must be an array of [key, state] pairs.");
  }

  const result = new Map<string, RngState>();

  for (const [index, entry] of value.entries()) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== "string" ||
      entry[0].length === 0 ||
      entry[0].length > 256
    ) {
      throw new TypeError(`rngStreams[${index}] has an invalid stream key or state.`);
    }

    if (result.has(entry[0])) {
      throw new TypeError(`rngStreams contains duplicate key ${entry[0]}.`);
    }

    result.set(entry[0], deserializeRngState(entry[1]));
  }

  return result;
}

function readActorKnowledge(value: unknown): readonly ActorKnowledgeEntry[] {
  if (value === undefined) {
    return Object.freeze([]);
  }

  if (!Array.isArray(value)) {
    throw new TypeError("actorKnowledgeEntries must be an array.");
  }

  return Object.freeze(
    (value as SerializedActorKnowledgeEntry[]).map((entry, index) => {
      if (!isRecord(entry)) {
        throw new TypeError(`actorKnowledgeEntries[${index}] must be an object.`);
      }

      return {
        ...entry,
        actorId: toActorId(requireNonEmptyString(entry.actorId, "actorId")),
        ...(entry.acquisitionEventId === undefined
          ? {}
          : {
              acquisitionEventId: toEventId(
                requireNonEmptyString(
                  entry.acquisitionEventId,
                  "acquisitionEventId"
                )
              )
            })
      } as ActorKnowledgeEntry;
    })
  );
}

function createBootstrapState(
  payload: CampaignBootstrap
): WorldState<unknown, unknown, unknown, unknown, unknown> {
  if (!isRecord(payload) || !isRecord(payload.campaign)) {
    throw new TypeError("Campaign bootstrap must include campaign metadata.");
  }

  const metadata = payload.campaign;
  const campaignId = toCampaignId(
    requireNonEmptyString(metadata.campaignId, "campaign.campaignId")
  );
  const day = requireNonNegativeSafeInteger(metadata.day, "campaign.day");
  const revision = requireNonNegativeSafeInteger(
    metadata.revision,
    "campaign.revision"
  );
  const seedValue = requireNonEmptyString(metadata.seed, "campaign.seed");

  if (!/^(?:0|-?[1-9][0-9]*)$/.test(seedValue)) {
    throw new TypeError("campaign.seed must be a canonical decimal bigint string.");
  }

  const rulesetVersion = requireNonEmptyString(
    metadata.rulesetVersion,
    "campaign.rulesetVersion"
  );
  const worldBaselineVersion = requireNonEmptyString(
    metadata.worldBaselineVersion,
    "campaign.worldBaselineVersion"
  );
  const contentVersion = requireNonEmptyString(
    metadata.contentVersion,
    "campaign.contentVersion"
  );

  return Object.freeze({
    campaign: Object.freeze({
      campaignId,
      day,
      revision,
      seed: BigInt(seedValue),
      rulesetVersion,
      worldBaselineVersion,
      contentVersion
    }),
    countries: readEntries(payload.countries, "countries", toCountryId),
    provinces: readEntries(payload.provinces, "provinces", toProvinceId),
    units: readEntries(payload.units, "units", toUnitId),
    wars: readEntries(payload.wars, "wars", toWarId),
    treaties: readEntries(payload.treaties, "treaties", toTreatyId),
    rngStreams: readRngEntries(payload.rngStreams),
    eventCursor: 0
  });
}

function parseCommand(value: unknown): GameCommand {
  if (!isRecord(value) || value.type !== "SetTaxRate") {
    throw new TypeError("Only validated SetTaxRate commands are currently supported.");
  }

  const command = value as unknown as SerializedSetTaxRateCommand;

  return {
    type: "SetTaxRate",
    commandId: toCommandId(
      requireNonEmptyString(command.commandId, "command.commandId")
    ),
    idempotencyKey: toIdempotencyKey(
      requireNonEmptyString(command.idempotencyKey, "command.idempotencyKey")
    ),
    campaignId: toCampaignId(
      requireNonEmptyString(command.campaignId, "command.campaignId")
    ),
    expectedRevision: requireNonNegativeSafeInteger(
      command.expectedRevision,
      "command.expectedRevision"
    ),
    actorId: toActorId(
      requireNonEmptyString(command.actorId, "command.actorId")
    ),
    countryId: toCountryId(
      requireNonEmptyString(command.countryId, "command.countryId")
    ),
    taxRateBasisPoints: command.taxRateBasisPoints
  };
}

function makeError(
  requestId: string,
  code: WorkerErrorCode,
  message: string,
  session?: CampaignSession
): SimulationWorkerResponse {
  return Object.freeze({
    type: "ENGINE_ERROR",
    requestId,
    code,
    message,
    ...(session
      ? {
          campaignId: session.campaignId,
          currentRevision: session.revision
        }
      : {})
  });
}

function assertSession(
  session: CampaignSession | undefined,
  campaignId: string
): asserts session is CampaignSession {
  if (!session) {
    throw Object.assign(new Error("No campaign has been initialized."), {
      workerCode: "NO_CAMPAIGN" as const
    });
  }

  if (session.campaignId !== campaignId) {
    throw Object.assign(
      new Error("Request campaign ID does not match the active session."),
      { workerCode: "CAMPAIGN_MISMATCH" as const }
    );
  }
}

function assertExpectedRevision(
  session: CampaignSession,
  expectedRevision: number
): void {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    throw Object.assign(
      new Error("expectedRevision must be a non-negative safe integer."),
      { workerCode: "INVALID_REQUEST" as const }
    );
  }

  if (session.revision !== expectedRevision) {
    throw Object.assign(
      new Error("The request was prepared for an outdated world revision."),
      { workerCode: "STALE_REVISION" as const }
    );
  }
}

function getWorkerErrorCode(error: unknown): WorkerErrorCode {
  if (isRecord(error) && typeof error.workerCode === "string") {
    return error.workerCode as WorkerErrorCode;
  }

  return "ENGINE_FAILURE";
}

/**
 * Attaches a serialized message controller to a Worker-like port. Requests are
 * processed in arrival order; PAUSE bypasses that queue so it can interrupt a
 * long ADVANCE_TICKS request at the next daily commit boundary.
 */
export function bindSimulationWorker(
  port: SimulationWorkerPort,
  options: SimulationWorkerOptions = {}
): () => void {
  const yieldControl =
    options.yieldControl ??
    (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const maxTicksPerRequest = options.maxTicksPerRequest ?? 3_650;

  if (!Number.isSafeInteger(maxTicksPerRequest) || maxTicksPerRequest < 1) {
    throw new RangeError("maxTicksPerRequest must be a positive safe integer.");
  }

  let runtime: WorkerRuntime | undefined;
  let paused = false;
  let activeAdvance:
    | { readonly requestId: string; ticksAdvanced: number }
    | undefined;
  let queue = Promise.resolve();
  let disposed = false;

  const emitError = (
    requestId: string,
    error: unknown,
    fallback: WorkerErrorCode = "ENGINE_FAILURE"
  ): void => {
    const code = getWorkerErrorCode(error);
    port.postMessage(
      makeError(
        requestId,
        code === "ENGINE_FAILURE" ? fallback : code,
        error instanceof Error ? error.message : "Unknown simulation worker error.",
        runtime?.session
      )
    );
  };

  const currentSession = (): CampaignSession => {
    if (!runtime) {
      throw Object.assign(
        new Error("Initialize a campaign before using the worker."),
        { workerCode: "NO_CAMPAIGN" as const }
      );
    }
    return runtime.session;
  };

  const emitProgress = (
    requestId: string,
    status: "running" | "completed" | "paused",
    ticksAdvanced: number
  ): void => {
    const session = currentSession();
    port.postMessage(
      Object.freeze({
        type: "TICK_PROGRESS",
        requestId,
        campaignId: session.campaignId,
        status,
        ticksAdvanced,
        day: session.day,
        revision: session.revision
      })
    );
  };

  const process = async (request: SimulationWorkerRequest): Promise<void> => {
    if (disposed) {
      return;
    }

    try {
      const protocolVersion = (request as { readonly protocolVersion?: unknown })
        .protocolVersion;

      if (protocolVersion !== undefined && protocolVersion !== 1) {
        throw Object.assign(
          new Error("Unsupported simulation worker protocol version."),
          { workerCode: "UNSUPPORTED_PROTOCOL_VERSION" as const }
        );
      }

      requireNonEmptyString(request.requestId, "requestId");

      switch (request.type) {
        case "INIT_CAMPAIGN": {
          if (runtime) {
            throw Object.assign(
              new Error("A campaign is already initialized."),
              { workerCode: "ALREADY_INITIALIZED" as const }
            );
          }

          try {
            const state = createBootstrapState(request.payload);
            const actorKnowledgeEntries = readActorKnowledge(
              request.payload.actorKnowledgeEntries
            );

            const session = createCampaign({
              initialState: state,
              systems: options.systems ?? [],
              actorKnowledgeEntries
            });

            runtime = { session };

            port.postMessage(
              Object.freeze({
                type: "READY",
                requestId: request.requestId,
                campaignId: session.campaignId,
                day: session.day,
                revision: session.revision
              })
            );
          } catch (error) {
            throw Object.assign(
              new Error(
                error instanceof Error
                  ? error.message
                  : "Invalid campaign bootstrap."
              ),
              { workerCode: "INVALID_CAMPAIGN_BOOTSTRAP" as const }
            );
          }
          return;
        }

        case "SUBMIT_COMMAND": {
          const session = currentSession();
          assertSession(session, request.campaignId);
          assertExpectedRevision(session, request.expectedRevision);

          const command = parseCommand(request.command);
          if (command.campaignId !== session.campaignId) {
            throw Object.assign(
              new Error("Command campaign ID does not match the active campaign."),
              { workerCode: "CAMPAIGN_MISMATCH" as const }
            );
          }

          const result = submitCommand(session, command);
          port.postMessage(
            Object.freeze({
              type: "COMMAND_RESULT",
              requestId: request.requestId,
              campaignId: session.campaignId,
              day: session.day,
              revision: session.revision,
              result
            })
          );
          return;
        }

        case "ADVANCE_TICKS": {
          const session = currentSession();
          assertSession(session, request.campaignId);
          assertExpectedRevision(session, request.expectedRevision);

          if (
            !Number.isSafeInteger(request.ticks) ||
            request.ticks < 0 ||
            request.ticks > maxTicksPerRequest
          ) {
            throw Object.assign(
              new Error(`ticks must be between 0 and ${maxTicksPerRequest}.`),
              { workerCode: "INVALID_TICK_COUNT" as const }
            );
          }

          paused = false;
          const active = { requestId: request.requestId, ticksAdvanced: 0 };
          activeAdvance = active;

          try {
            for (let index = 0; index < request.ticks; index += 1) {
              if (paused) {
                break;
              }

              advanceDays(session, 1);
              active.ticksAdvanced += 1;

              const isComplete = active.ticksAdvanced === request.ticks;
              emitProgress(
                request.requestId,
                isComplete ? "completed" : "running",
                active.ticksAdvanced
              );

              if (isComplete) {
                return;
              }

              await yieldControl();
            }

            if (paused) {
              emitProgress(request.requestId, "paused", active.ticksAdvanced);
              return;
            }

            if (request.ticks === 0) {
              emitProgress(request.requestId, "completed", 0);
            }
          } finally {
            if (activeAdvance === active) {
              activeAdvance = undefined;
            }
          }
          return;
        }

        case "GET_SNAPSHOT": {
          const session = currentSession();
          assertSession(session, request.campaignId);

          if (
            !Number.isSafeInteger(request.asOfTick) ||
            request.asOfTick !== session.day
          ) {
            throw Object.assign(
              new Error("Snapshots are available only for the current committed tick."),
              { workerCode: "INVALID_SNAPSHOT_TICK" as const }
            );
          }

          const snapshot = getSnapshot(session, toActorId(request.actorId));
          port.postMessage(
            Object.freeze({
              type: "SNAPSHOT",
              requestId: request.requestId,
              campaignId: session.campaignId,
              snapshot
            })
          );
          return;
        }

        case "EXPORT_SAVE":
        case "IMPORT_SAVE": {
          throw Object.assign(
            new Error(
              "Versioned save serialization and IndexedDB persistence have not been implemented yet."
            ),
            { workerCode: "SAVE_NOT_IMPLEMENTED" as const }
          );
        }

        case "PAUSE":
          return;

        default: {
          const exhaustive: never = request;
          throw Object.assign(
            new Error(`Unsupported worker request: ${String(exhaustive)}`),
            { workerCode: "INVALID_REQUEST" as const }
          );
        }
      }
    } catch (error) {
      const fallback =
        request.type === "INIT_CAMPAIGN"
          ? "INVALID_CAMPAIGN_BOOTSTRAP"
          : "ENGINE_FAILURE";
      emitError(request.requestId, error, fallback);
    }
  };

  const listener = (event: { readonly data: SimulationWorkerRequest }): void => {
    const request = event.data;

    if (!request || typeof request !== "object") {
      emitError(
        "unknown",
        new TypeError("Worker message must be an object."),
        "INVALID_REQUEST"
      );
      return;
    }

    if (request.type === "PAUSE") {
      if (request.campaignId && runtime?.session.campaignId !== request.campaignId) {
        emitError(
          request.requestId,
          Object.assign(new Error("Pause request campaign ID does not match."), {
            workerCode: "CAMPAIGN_MISMATCH" as const
          }),
          "INVALID_REQUEST"
        );
        return;
      }

      if (!runtime) {
        emitError(
          request.requestId,
          Object.assign(new Error("No campaign has been initialized."), {
            workerCode: "NO_CAMPAIGN" as const
          }),
          "INVALID_REQUEST"
        );
        return;
      }

      paused = true;
      emitProgress(
        request.requestId,
        "paused",
        activeAdvance?.ticksAdvanced ?? 0
      );
      return;
    }

    queue = queue.then(() => process(request));
  };

  port.addEventListener("message", listener);

  return () => {
    disposed = true;
    port.removeEventListener("message", listener);
  };
}
