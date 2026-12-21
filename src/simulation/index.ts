export {
  createActorKnowledgeReadModel,
  normalizeActorKnowledgeEntries,
  type ActorKnowledgeEntry,
  type ActorKnowledgeReadModel,
  type ActorKnowledgeSource,
  type ActorKnowledgeStatus,
  type KnowledgeConfidence,
  type KnowledgeObservationPeriod,
  type KnowledgeUncertaintyRange
} from "./domain/actor-knowledge";

export {
  createCampaign,
  advanceDays,
  getSnapshot,
  submitCommand,
  type AdvanceDaysResult,
  type CampaignConfig,
  type CampaignSession,
  type CampaignSnapshot
} from "./core/session";

export { hashWorldState } from "./core/hash";
export {
  type GameCommand,
  type CommandResult,
  type CommandRejectionCode,
  type SetTaxRateCommand,
  type CommandLedger,
  type CommandApplication
} from "./core/commands";
export { type GameEvent, type EventLedger } from "./core/events";
export type { WorldState, CampaignMetadata, RngStreamState } from "./domain/world-state";
