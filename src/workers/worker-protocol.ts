
import type { ActorKnowledgeEntry } from "../simulation/domain/actor-knowledge";
import type { SetTaxRateCommand, CommandResult } from "../simulation/core/commands";
import type { CampaignSnapshot } from "../simulation/core/session";
import type { SerializedRngState } from "../simulation/core/rng";

export const SIMULATION_WORKER_PROTOCOL_VERSION = 1 as const;

export interface SerializedCampaignMetadata {
  readonly campaignId: string;
  readonly day: number;
  readonly revision: number;
  readonly rulesetVersion: string;
  readonly worldBaselineVersion: string;
  readonly contentVersion: string;
  /** Decimal signed integer string; never a JSON number. */
  readonly seed: string;
}

export type SerializedActorKnowledgeEntry = Omit<
  ActorKnowledgeEntry,
  "actorId" | "acquisitionEventId"
> & {
  readonly actorId: string;
  readonly acquisitionEventId?: string;
};

export interface CampaignBootstrap {
  readonly campaign: SerializedCampaignMetadata;
  readonly countries?: readonly (readonly [string, unknown])[];
  readonly provinces?: readonly (readonly [string, unknown])[];
  readonly units?: readonly (readonly [string, unknown])[];
  readonly wars?: readonly (readonly [string, unknown])[];
  readonly treaties?: readonly (readonly [string, unknown])[];
  readonly rngStreams?: readonly (readonly [string, SerializedRngState])[];
  readonly actorKnowledgeEntries?: readonly SerializedActorKnowledgeEntry[];
}

export type SerializedSetTaxRateCommand = Omit<
  SetTaxRateCommand,
  "commandId" | "idempotencyKey" | "campaignId" | "actorId" | "countryId"
> & {
  readonly commandId: string;
  readonly idempotencyKey: string;
  readonly campaignId: string;
  readonly actorId: string;
  readonly countryId: string;
};

export interface WorkerRequestBase {
  readonly requestId: string;
  readonly protocolVersion?: typeof SIMULATION_WORKER_PROTOCOL_VERSION;
}

export type SimulationWorkerRequest =
  | (WorkerRequestBase & {
      readonly type: "INIT_CAMPAIGN";
      readonly payload: CampaignBootstrap;
    })
  | (WorkerRequestBase & {
      readonly type: "SUBMIT_COMMAND";
      readonly campaignId: string;
      readonly expectedRevision: number;
      readonly command: SerializedSetTaxRateCommand;
    })
  | (WorkerRequestBase & {
      readonly type: "ADVANCE_TICKS";
      readonly campaignId: string;
      readonly expectedRevision: number;
      readonly ticks: number;
    })
  | (WorkerRequestBase & {
      readonly type: "PAUSE";
      readonly campaignId?: string;
    })
  | (WorkerRequestBase & {
      readonly type: "GET_SNAPSHOT";
      readonly campaignId: string;
      readonly actorId: string;
      readonly asOfTick: number;
    })
  | (WorkerRequestBase & {
      readonly type: "EXPORT_SAVE";
      readonly campaignId: string;
    })
  | (WorkerRequestBase & {
      readonly type: "IMPORT_SAVE";
      readonly payload: unknown;
    });

export type WorkerErrorCode =
  | "INVALID_REQUEST"
  | "UNSUPPORTED_PROTOCOL_VERSION"
  | "INVALID_CAMPAIGN_BOOTSTRAP"
  | "ALREADY_INITIALIZED"
  | "NO_CAMPAIGN"
  | "CAMPAIGN_MISMATCH"
  | "STALE_REVISION"
  | "INVALID_TICK_COUNT"
  | "INVALID_SNAPSHOT_TICK"
  | "SAVE_NOT_IMPLEMENTED"
  | "ENGINE_FAILURE";

export type SimulationWorkerResponse =
  | (WorkerRequestBase & {
      readonly type: "READY";
      readonly campaignId: string;
      readonly day: number;
      readonly revision: number;
    })
  | (WorkerRequestBase & {
      readonly type: "COMMAND_RESULT";
      readonly campaignId: string;
      readonly day: number;
      readonly revision: number;
      readonly result: CommandResult;
    })
  | (WorkerRequestBase & {
      readonly type: "TICK_PROGRESS";
      readonly campaignId: string;
      readonly status: "running" | "completed" | "paused";
      readonly ticksAdvanced: number;
      readonly day: number;
      readonly revision: number;
    })
  | (WorkerRequestBase & {
      readonly type: "SNAPSHOT";
      readonly campaignId: string;
      readonly snapshot: CampaignSnapshot;
    })
  | (WorkerRequestBase & {
      readonly type: "ENGINE_ERROR";
      readonly code: WorkerErrorCode;
      readonly message: string;
      readonly campaignId?: string;
      readonly currentRevision?: number;
    });
