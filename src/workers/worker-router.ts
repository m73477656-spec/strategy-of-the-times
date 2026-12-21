import {
  parseWorkerRequest,
  parseWorkerResponse,
  compareSnapshotFreshness,
  WorkerProtocolError,
  type AdvanceTicksRequest,
  type InitCampaignRequest,
  type SubmitCommandRequest,
  type WorkerEngineErrorResponse,
  type WorkerRequest,
  type WorkerResponse,
  type WorkerSnapshot
} from "./protocol";

export interface WorkerTickProgress {
  readonly day: number;
  readonly revision: number;
  readonly completedTicks: number;
  readonly totalTicks: number;
}

export interface WorkerCommandOutcome {
  readonly accepted: boolean;
  readonly revision: number;
  readonly effectiveDay?: number;
  readonly rejectionCode?: string;
}

export interface WorkerSaveResult {
  readonly revision: number;
  readonly saveEnvelope: unknown;
}

/**
 * Adapter contract implemented by the engine-facing worker module.
 * No Worker, DOM or IndexedDB types appear in the simulation engine.
 */
export interface WorkerSessionPort {
  readonly campaignId: string;
  readonly actorId: string;
  readonly revision: number;
  submitCommand(request: SubmitCommandRequest): Promise<WorkerCommandOutcome>;
  advanceTicks(
    request: AdvanceTicksRequest,
    onProgress: (progress: WorkerTickProgress) => void
  ): Promise<void>;
  pause(): Promise<void>;
  getSnapshot(actorId: string, asOfDay: number): Promise<WorkerSnapshot>;
  exportSave(): Promise<WorkerSaveResult>;
}

export interface WorkerEnginePort {
  createCampaign(request: InitCampaignRequest): Promise<WorkerSessionPort>;
  restoreCampaign(saveEnvelope: unknown): Promise<WorkerSessionPort>;
}

export interface WorkerMessageRouter {
  handle(message: unknown): Promise<readonly WorkerResponse[]>;
  getActiveCampaignId(): string | null;
  getActiveRevision(): number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function response<T extends WorkerResponse>(value: T): WorkerResponse {
  return parseWorkerResponse(value);
}

function errorCodeFor(error: unknown): WorkerEngineErrorResponse["code"] {
  if (error instanceof WorkerProtocolError) {
    return error.code;
  }

  if (error instanceof Error && error.name === "SaveCompatibilityError") {
    return "SAVE_INCOMPATIBLE";
  }
  if (error instanceof Error && error.name === "SaveFormatError") {
    return "SAVE_INVALID";
  }

  return "INTERNAL_ERROR";
}

function makeErrorResponse(
  requestId: string,
  error: unknown,
  campaignId?: string
): WorkerEngineErrorResponse {
  const code = errorCodeFor(error);
  const message =
    error instanceof Error ? error.message : "The worker failed with an unknown error.";

  return {
    protocolVersion: 1,
    type: "ENGINE_ERROR",
    requestId,
    ...(campaignId === undefined ? {} : { campaignId }),
    code,
    message,
    retriable:
      code === "STALE_REVISION" ||
      code === "PERSISTENCE_FAILED" ||
      code === "TICK_FAILED"
  };
}

function requestIdFromUnknown(value: unknown): string {
  if (isRecord(value) && typeof value.requestId === "string" && value.requestId.length > 0) {
    return value.requestId.slice(0, 256);
  }
  return "request.invalid";
}

function requireActiveSession(
  session: WorkerSessionPort | null
): WorkerSessionPort {
  if (!session) {
    throw new WorkerProtocolError(
      "No campaign is initialized in this worker.",
      "NO_ACTIVE_CAMPAIGN"
    );
  }
  return session;
}

function requireCampaign(
  session: WorkerSessionPort,
  requestedCampaignId: string
): void {
  if (session.campaignId !== requestedCampaignId) {
    throw new WorkerProtocolError(
      "Request campaignId does not match the active campaign.",
      "CAMPAIGN_MISMATCH"
    );
  }
}

function requireRevision(
  session: WorkerSessionPort,
  expectedRevision: number
): void {
  if (session.revision !== expectedRevision) {
    throw new WorkerProtocolError(
      `Stale campaign revision: expected ${expectedRevision}, current ${session.revision}.`,
      "STALE_REVISION"
    );
  }
}


export function createWorkerMessageRouter(
  engine: WorkerEnginePort,
  onProgressResponse?: (response: WorkerResponse) => void
): WorkerMessageRouter {
  let activeSession: WorkerSessionPort | null = null;
  let latestSnapshot: WorkerSnapshot | null = null;
  let serialQueue: Promise<void> = Promise.resolve();

  async function dispatch(message: unknown): Promise<readonly WorkerResponse[]> {
    const fallbackRequestId = requestIdFromUnknown(message);
    let request: WorkerRequest;

    try {
      request = parseWorkerRequest(message);
    } catch (error) {
      return Object.freeze([
        response(makeErrorResponse(fallbackRequestId, error, activeSession?.campaignId))
      ]);
    }

    try {
      switch (request.type) {
        case "INIT_CAMPAIGN": {
          if (activeSession) {
            throw new WorkerProtocolError(
              "An active campaign already exists; export or pause it before initialization.",
              "INVALID_REQUEST"
            );
          }

          const session = await engine.createCampaign(request);
          if (session.actorId !== request.actorId) {
            throw new WorkerProtocolError(
              "The engine initialized a session for a different actor.",
              "CAMPAIGN_MISMATCH"
            );
          }

          activeSession = session;
          latestSnapshot = null;

          return Object.freeze([
            response({
              protocolVersion: 1,
              type: "READY",
              requestId: request.requestId,
              campaignId: session.campaignId,
              revision: session.revision
            })
          ]);
        }

        case "IMPORT_SAVE": {
          if (activeSession) {
            throw new WorkerProtocolError(
              "Cannot import a save while another campaign is active.",
              "INVALID_REQUEST"
            );
          }

          const session = await engine.restoreCampaign(request.saveEnvelope);
          activeSession = session;
          latestSnapshot = null;

          return Object.freeze([
            response({
              protocolVersion: 1,
              type: "READY",
              requestId: request.requestId,
              campaignId: session.campaignId,
              revision: session.revision
            })
          ]);
        }

        case "SUBMIT_COMMAND": {
          const session = requireActiveSession(activeSession);
          requireCampaign(session, request.campaignId);
          requireRevision(session, request.expectedRevision);

          const outcome = await session.submitCommand(request);
          return Object.freeze([
            response({
              protocolVersion: 1,
              type: "COMMAND_RESULT",
              requestId: request.requestId,
              campaignId: session.campaignId,
              accepted: outcome.accepted,
              revision: outcome.revision,
              ...(outcome.effectiveDay === undefined
                ? {}
                : { effectiveDay: outcome.effectiveDay }),
              ...(outcome.rejectionCode === undefined
                ? {}
                : { rejectionCode: outcome.rejectionCode })
            })
          ]);
        }

        case "ADVANCE_TICKS": {
          const session = requireActiveSession(activeSession);
          requireCampaign(session, request.campaignId);
          requireRevision(session, request.expectedRevision);

          const progressResponses: WorkerResponse[] = [];
          await session.advanceTicks(request, (progress) => {
            const progressResponse = response({
              protocolVersion: 1,
              type: "TICK_PROGRESS",
              requestId: request.requestId,
              campaignId: session.campaignId,
              day: progress.day,
              revision: progress.revision,
              completedTicks: progress.completedTicks,
              totalTicks: progress.totalTicks
            });
            progressResponses.push(progressResponse);
            onProgressResponse?.(progressResponse);
          });

          return Object.freeze(progressResponses);
        }

        case "PAUSE": {
          const session = requireActiveSession(activeSession);
          requireCampaign(session, request.campaignId);
          await session.pause();

          return Object.freeze([
            response({
              protocolVersion: 1,
              type: "PAUSED",
              requestId: request.requestId,
              campaignId: session.campaignId,
              revision: session.revision
            })
          ]);
        }

        case "GET_SNAPSHOT": {
          const session = requireActiveSession(activeSession);
          requireCampaign(session, request.campaignId);
          if (request.actorId !== session.actorId) {
            throw new WorkerProtocolError(
              "A session cannot expose another actor's private knowledge.",
              "CAMPAIGN_MISMATCH"
            );
          }

          const snapshot = await session.getSnapshot(
            request.actorId,
            request.asOfDay
          );
          if (
            snapshot.campaignId !== session.campaignId ||
            snapshot.actorId !== session.actorId
          ) {
            throw new WorkerProtocolError(
              "Engine returned a snapshot outside the active campaign or actor context.",
              "CAMPAIGN_MISMATCH"
            );
          }
          const freshness = compareSnapshotFreshness(latestSnapshot, snapshot);
          if (freshness === "wrong-campaign" || freshness === "wrong-actor") {
            throw new WorkerProtocolError(
              "Engine returned a snapshot outside the active campaign or actor context.",
              "CAMPAIGN_MISMATCH"
            );
          }
          if (freshness === "stale") {
            throw new WorkerProtocolError(
              "Engine returned an out-of-order snapshot.",
              "STALE_REVISION"
            );
          }

          const parsed = response({
            protocolVersion: 1,
            type: "SNAPSHOT",
            requestId: request.requestId,
            snapshot
          });
          latestSnapshot = snapshot;
          return Object.freeze([parsed]);
        }

        case "EXPORT_SAVE": {
          const session = requireActiveSession(activeSession);
          requireCampaign(session, request.campaignId);
          requireRevision(session, request.expectedRevision);

          const save = await session.exportSave();
          if (save.revision !== session.revision) {
            throw new WorkerProtocolError(
              "Save revision does not match the active committed revision.",
              "STALE_REVISION"
            );
          }

          return Object.freeze([
            response({
              protocolVersion: 1,
              type: "SAVE_DATA",
              requestId: request.requestId,
              campaignId: session.campaignId,
              revision: save.revision,
              saveEnvelope: save.saveEnvelope
            })
          ]);
        }
        default:
          throw new WorkerProtocolError("Worker request type is not supported.");
      }
    } catch (error) {
      return Object.freeze([
        response(makeErrorResponse(request.requestId, error, activeSession?.campaignId))
      ]);
    }
  }

  return Object.freeze({
    handle(message: unknown): Promise<readonly WorkerResponse[]> {
      const result = serialQueue.then(() => dispatch(message));
      serialQueue = result.then(
        () => undefined,
        () => undefined
      );
      return result;
    },
    getActiveCampaignId(): string | null {
      return activeSession?.campaignId ?? null;
    },
    getActiveRevision(): number | null {
      return activeSession?.revision ?? null;
    }
  });
}
