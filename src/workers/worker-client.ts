import {
  compareSnapshotFreshness,
  parseWorkerResponse,
  WORKER_PROTOCOL_VERSION,
  type AdvanceTicksRequest,
  type GetSnapshotRequest,
  type InitCampaignRequest,
  type SubmitCommandRequest,
  type WorkerRequest,
  type WorkerResponse,
  type WorkerSnapshot,
  type WorkerEngineErrorResponse,
  type WorkerReadyResponse,
  type WorkerTickProgressResponse,
  type WorkerSnapshotResponse,
  type WorkerSaveDataResponse
} from "./protocol";
import {
  deserializeSaveEnvelope,
  type SaveCompatibility,
  type SaveEnvelope
} from "../persistence/save-format";
import type { SaveSummary } from "../persistence/indexeddb-save-repository";

export interface WorkerMessageEventLike {
  readonly data: unknown;
}

export interface WorkerTransportPort {
  postMessage(message: WorkerRequest): void;
  addEventListener(
    type: "message",
    listener: (event: WorkerMessageEventLike) => void
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: WorkerMessageEventLike) => void
  ): void;
}

export interface WorkerSessionIdentity {
  readonly campaignId: string;
  readonly actorId: string;
  readonly revision: number;
  readonly day: number;
}

export interface AdvanceTicksOptions {
  readonly onProgress?: (progress: WorkerTickProgressResponse) => void;
}

export interface CampaignSaveRepositoryPort {
  save(
    envelope: SaveEnvelope,
    expectedPreviousRevision: number | null
  ): Promise<SaveSummary>;
}

type WorkerRequestInput =
  | Omit<Extract<WorkerRequest, {type:"INIT_CAMPAIGN"}>, "protocolVersion" | "requestId">
  | Omit<Extract<WorkerRequest, {type:"SUBMIT_COMMAND"}>, "protocolVersion" | "requestId">
  | Omit<Extract<WorkerRequest, {type:"ADVANCE_TICKS"}>, "protocolVersion" | "requestId">
  | Omit<Extract<WorkerRequest, {type:"PAUSE"}>, "protocolVersion" | "requestId">
  | Omit<Extract<WorkerRequest, {type:"GET_SNAPSHOT"}>, "protocolVersion" | "requestId">
  | Omit<Extract<WorkerRequest, {type:"EXPORT_SAVE"}>, "protocolVersion" | "requestId">
  | Omit<Extract<WorkerRequest, {type:"IMPORT_SAVE"}>, "protocolVersion" | "requestId">;

export interface WorkerClientErrorOptions {
  readonly code: WorkerEngineErrorResponse["code"];
  readonly requestId?: string;
  readonly retriable?: boolean;
}

export class WorkerClientError extends Error {
  readonly code: WorkerEngineErrorResponse["code"];
  readonly requestId: string | null;
  readonly retriable: boolean;

  constructor(message: string, options: WorkerClientErrorOptions) {
    super(message);
    this.name = "WorkerClientError";
    this.code = options.code;
    this.requestId = options.requestId ?? null;
    this.retriable = options.retriable ?? false;
  }
}

interface PendingRequest {
  readonly resolve: (response: WorkerResponse) => void;
  readonly reject: (error: Error) => void;
  readonly onProgress?: (progress: WorkerTickProgressResponse) => void;
  readonly terminalProgress?: boolean;
}

export interface WorkerClient {
  initializeCampaign(
    request: Omit<InitCampaignRequest, "protocolVersion" | "requestId">
  ): Promise<WorkerReadyResponse>;
  submitCommand(
    command: Readonly<Record<string, unknown>>,
    idempotencyKey: string
  ): Promise<Extract<WorkerResponse, {type:"COMMAND_RESULT"}>>;
  advanceTicks(
    ticks: number,
    options?: AdvanceTicksOptions
  ): Promise<WorkerTickProgressResponse>;
  pause(): Promise<Extract<WorkerResponse, {type:"PAUSED"}>>;
  getSnapshot(): Promise<WorkerSnapshotResponse>;
  exportAndPersist(
    repository: CampaignSaveRepositoryPort,
    expectedPreviousRevision: number | null
  ): Promise<SaveSummary>;
  getSession(): WorkerSessionIdentity | null;
  getLatestSnapshot(): WorkerSnapshot | null;
  dispose(): void;
}

function makeRequestId(prefix: string, sequence: number): string {
  return `client.${prefix}.${sequence.toString(10).padStart(8, "0")}`;
}

function toClientError(
  response: WorkerEngineErrorResponse
): WorkerClientError {
  return new WorkerClientError(response.message, {
    code: response.code,
    requestId: response.requestId,
    retriable: response.retriable
  });
}

function isWorkerResponseWithType<T extends WorkerResponse["type"]>(
  response: WorkerResponse,
  type: T
): response is Extract<WorkerResponse, {type:T}> {
  return response.type === type;
}

/**
 * Main-thread request/response client.
 *
 * It owns transport request correlation and freshness checks only. It never
 * mutates authoritative simulation state; the worker's committed revision is
 * mirrored here solely to form optimistic-concurrency requests.
 */
export function createWorkerClient(
  transport: WorkerTransportPort
): WorkerClient {
  const pending = new Map<string, PendingRequest>();
  let requestSequence = 0;
  let disposed = false;
  let session: WorkerSessionIdentity | null = null;
  let compatibility: SaveCompatibility | null = null;
  let latestSnapshot: WorkerSnapshot | null = null;

  const createRequestId = (prefix: string): string => {
    requestSequence += 1;
    return makeRequestId(prefix, requestSequence);
  };

  const rejectAll = (error: Error): void => {
    for (const [requestId, item] of pending) {
      pending.delete(requestId);
      item.reject(error);
    }
  };

  const handleMessage = (event: WorkerMessageEventLike): void => {
    if (disposed) return;

    let response: WorkerResponse;
    try {
      response = parseWorkerResponse(event.data);
    } catch (error) {
      if (error instanceof WorkerProtocolError) {
        const requestId =
          typeof event.data === "object" &&
          event.data !== null &&
          "requestId" in event.data &&
          typeof (event.data as {requestId?: unknown}).requestId === "string"
            ? (event.data as {requestId:string}).requestId
            : null;
        if (requestId) {
          const item = pending.get(requestId);
          if (item) {
            pending.delete(requestId);
            item.reject(
              new WorkerClientError(error.message, {
                code: error.code,
                requestId
              })
            );
          }
        }
      }
      return;
    }

    const item = pending.get(response.requestId);
    if (!item) return;

    if (isWorkerResponseWithType(response, "ENGINE_ERROR")) {
      pending.delete(response.requestId);
      item.reject(toClientError(response));
      return;
    }

    if (isWorkerResponseWithType(response, "READY")) {
      session = {
        campaignId: response.campaignId,
        actorId: session?.actorId ?? "",
        revision: response.revision,
        day: 0
      };
      pending.delete(response.requestId);
      item.resolve(response);
      return;
    }

    if (isWorkerResponseWithType(response, "COMMAND_RESULT")) {
      if (session && response.campaignId === session.campaignId) {
        session = {
          ...session,
          revision: Math.max(session.revision, response.revision),
          day: response.effectiveDay ?? session.day
        };
      }
      pending.delete(response.requestId);
      item.resolve(response);
      return;
    }

    if (isWorkerResponseWithType(response, "TICK_PROGRESS")) {
      if (!session || response.campaignId !== session.campaignId) {
        pending.delete(response.requestId);
        item.reject(
          new WorkerClientError(
            "Worker progress belongs to a different campaign.",
            {code:"CAMPAIGN_MISMATCH",requestId:response.requestId}
          )
        );
        return;
      }

      session = {
        ...session,
        revision: Math.max(session.revision, response.revision),
        day: Math.max(session.day, response.day)
      };
      item.onProgress?.(response);

      if (
        item.terminalProgress &&
        response.completedTicks === response.totalTicks
      ) {
        pending.delete(response.requestId);
        item.resolve(response);
      }
      return;
    }

    if (isWorkerResponseWithType(response, "SNAPSHOT")) {
      if (
        !session ||
        response.snapshot.campaignId !== session.campaignId ||
        response.snapshot.actorId !== session.actorId
      ) {
        pending.delete(response.requestId);
        item.reject(
          new WorkerClientError(
            "Snapshot does not belong to the active campaign and actor.",
            {code:"CAMPAIGN_MISMATCH",requestId:response.requestId}
          )
        );
        return;
      }

      const freshness = latestSnapshot
        ? compareSnapshotFreshness(latestSnapshot,response.snapshot)
        : "accept";
      if (freshness !== "accept") {
        pending.delete(response.requestId);
        item.reject(
          new WorkerClientError(
            `Snapshot rejected by freshness guard: ${freshness}.`,
            {
              code:
                freshness === "stale"
                  ? "STALE_REVISION"
                  : "CAMPAIGN_MISMATCH",
              requestId:response.requestId
            }
          )
        );
        return;
      }

      latestSnapshot = response.snapshot;
      pending.delete(response.requestId);
      item.resolve(response);
      return;
    }

    if (isWorkerResponseWithType(response, "SAVE_DATA")) {
      pending.delete(response.requestId);
      if (!session || response.campaignId !== session.campaignId) {
        item.reject(
          new WorkerClientError(
            "Save response belongs to a different campaign.",
            {code:"CAMPAIGN_MISMATCH",requestId:response.requestId}
          )
        );
        return;
      }
      if (response.revision !== session.revision) {
        item.reject(
          new WorkerClientError(
            "Save response revision does not match the latest committed revision.",
            {code:"STALE_REVISION",requestId:response.requestId}
          )
        );
        return;
      }
      item.resolve(response);
      return;
    }

    if (isWorkerResponseWithType(response, "PAUSED")) {
      pending.delete(response.requestId);
      item.resolve(response);
      return;
    }

    pending.delete(response.requestId);
    item.resolve(response);
  };

  transport.addEventListener("message", handleMessage);

  const request = (
    message: WorkerRequestInput,
    prefix: string,
    options: {
      readonly onProgress?: (progress: WorkerTickProgressResponse) => void;
      readonly terminalProgress?: boolean;
    } = {}
  ): Promise<WorkerResponse> => {
    if (disposed) {
      return Promise.reject(
        new WorkerClientError("Worker client has been disposed.", {
          code:"NO_ACTIVE_CAMPAIGN"
        })
      );
    }

    const requestId = createRequestId(prefix);
    const outgoing = {
      ...message,
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId
    } as WorkerRequest;

    return new Promise((resolve,reject) => {
      pending.set(requestId,{
        resolve,
        reject,
        ...(options.onProgress === undefined ? {} : {onProgress:options.onProgress}),
        ...(options.terminalProgress === undefined
          ? {}
          : {terminalProgress:options.terminalProgress})
      });

      try {
        transport.postMessage(outgoing);
      } catch (error) {
        pending.delete(requestId);
        reject(
          new WorkerClientError(
            error instanceof Error ? error.message : String(error),
            {code:"INTERNAL_ERROR",requestId}
          )
        );
      }
    });
  };

  const requireSession = (): WorkerSessionIdentity => {
    if (!session) {
      throw new WorkerClientError("No campaign is initialized.", {
        code:"NO_ACTIVE_CAMPAIGN"
      });
    }
    return session;
  };

  return Object.freeze({
    async initializeCampaign(
      input: Omit<InitCampaignRequest, "protocolVersion" | "requestId">
    ): Promise<WorkerReadyResponse> {
      if (session) {
        throw new WorkerClientError("A campaign is already active.", {
          code:"INVALID_REQUEST"
        });
      }
      session = {
        campaignId: "",
        actorId: input.actorId,
        revision: 0,
        day: 0
      };
      compatibility = {
        engineVersion: "0.1.0",
        rulesetVersion: input.rulesetVersion,
        worldBaselineVersion: input.worldBaselineVersion,
        contentVersion: input.contentVersion
      };

      try {
        const response = await request(input,"init");
        if (!isWorkerResponseWithType(response,"READY")) {
          throw new WorkerClientError("Worker did not return READY.", {
            code:"INVALID_REQUEST",
            requestId:response.requestId
          });
        }
        session = {
          campaignId: response.campaignId,
          actorId: input.actorId,
          revision: response.revision,
          day: 0
        };
        return response;
      } catch (error) {
        session = null;
        compatibility = null;
        throw error;
      }
    },

    async submitCommand(
      command: Readonly<Record<string,unknown>>,
      idempotencyKey: string
    ) {
      const current = requireSession();
      const requestId = createRequestId("command");
      const message: SubmitCommandRequest = {
        protocolVersion:1,
        type:"SUBMIT_COMMAND",
        requestId,
        campaignId:current.campaignId,
        expectedRevision:current.revision,
        commandId:requestId,
        idempotencyKey,
        command
      };
      const responsePromise = new Promise<WorkerResponse>((resolve,reject)=>{
        pending.set(requestId,{resolve,reject});
        try {
          transport.postMessage(message);
        } catch(error) {
          pending.delete(requestId);
          reject(new WorkerClientError(
            error instanceof Error?error.message:String(error),
            {code:"INTERNAL_ERROR",requestId}
          ));
        }
      });
      const response = await responsePromise;
      if (!isWorkerResponseWithType(response,"COMMAND_RESULT")) {
        throw new WorkerClientError("Worker did not return COMMAND_RESULT.", {
          code:"INVALID_REQUEST",requestId
        });
      }
      return response;
    },

    async advanceTicks(ticks:number, options:AdvanceTicksOptions = {}) {
      const current=requireSession();
      const response = await request({
        type:"ADVANCE_TICKS",
        campaignId:current.campaignId,
        expectedRevision:current.revision,
        ticks
      },"advance",{
        onProgress:options.onProgress,
        terminalProgress:true
      });
      if(!isWorkerResponseWithType(response,"TICK_PROGRESS")) {
        throw new WorkerClientError("Worker did not return terminal tick progress.", {
          code:"INVALID_REQUEST",requestId:response.requestId
        });
      }
      return response;
    },

    async pause() {
      const current=requireSession();
      const response=await request({
        type:"PAUSE",
        campaignId:current.campaignId
      },"pause");
      if(!isWorkerResponseWithType(response,"PAUSED")) {
        throw new WorkerClientError("Worker did not return PAUSED.", {
          code:"INVALID_REQUEST",requestId:response.requestId
        });
      }
      return response;
    },

    async getSnapshot() {
      const current=requireSession();
      const message: Omit<GetSnapshotRequest,"protocolVersion"|"requestId"> = {
        type:"GET_SNAPSHOT",
        campaignId:current.campaignId,
        actorId:current.actorId,
        asOfDay:current.day
      };
      const response=await request(message,"snapshot");
      if(!isWorkerResponseWithType(response,"SNAPSHOT")) {
        throw new WorkerClientError("Worker did not return SNAPSHOT.", {
          code:"INVALID_REQUEST",requestId:response.requestId
        });
      }
      return response;
    },

    async exportAndPersist(
      repository: CampaignSaveRepositoryPort,
      expectedPreviousRevision:number|null
    ):Promise<SaveSummary> {
      const current=requireSession();
      const response=await request({
        type:"EXPORT_SAVE",
        campaignId:current.campaignId,
        expectedRevision:current.revision
      },"export-save");
      if(!isWorkerResponseWithType(response,"SAVE_DATA")) {
        throw new WorkerClientError("Worker did not return SAVE_DATA.", {
          code:"INVALID_REQUEST",requestId:response.requestId
        });
      }

      const envelope=deserializeSaveEnvelope(
        JSON.stringify(response.saveEnvelope,(_key,value:unknown)=>
          typeof value==="bigint"?{$bigint:value.toString(10)}:value
        ),
        compatibility ?? undefined
      );
      if (
        envelope.campaignId!==current.campaignId ||
        envelope.revision!==response.revision ||
        response.revision!==current.revision
      ) {
        throw new WorkerClientError(
          "Save envelope does not match the requested committed campaign revision.",
          {code:"STALE_REVISION",requestId:response.requestId}
        );
      }

      return repository.save(envelope,expectedPreviousRevision);
    },

    getSession():WorkerSessionIdentity|null {
      return session===null || session.campaignId===""
        ? null
        : Object.freeze({...session});
    },

    getLatestSnapshot():WorkerSnapshot|null {
      return latestSnapshot;
    },

    dispose():void {
      if(disposed) return;
      disposed=true;
      transport.removeEventListener("message",handleMessage);
      rejectAll(new WorkerClientError("Worker client disposed.",{
        code:"NO_ACTIVE_CAMPAIGN"
      }));
      session=null;
      latestSnapshot=null;
      compatibility=null;
    }
  });
}
