import type {
  CampaignId,
  CountryId,
  ProvinceId,
  TreatyId,
  UnitId,
  WarId
} from "./ids";

export interface CampaignMetadata {
  readonly campaignId: CampaignId;
  /** Whole days since the World Baseline epoch, 2025-01-01 00:00 UTC. */
  readonly day: number;
  /** Monotonically increasing committed world revision. */
  readonly revision: number;
  readonly rulesetVersion: string;
  readonly worldBaselineVersion: string;
  readonly contentVersion: string;
  readonly seed: bigint;
}

/** State for one versioned deterministic xoshiro256** stream. */
export interface RngStreamState {
  readonly algorithm: "xoshiro256**";
  readonly seedExpansion: "splitmix64-v1";
  readonly forkAlgorithm: "fnv1a64-stream-v1";
  readonly words: readonly [bigint, bigint, bigint, bigint];
}

/**
 * Authoritative mutable campaign state.
 *
 * The generic state parameters keep the kernel independent from subsystem
 * implementations while preserving typed, stable entity indexes. WorldBaseline
 * and ActorKnowledge intentionally live in separate data models.
 */
export interface WorldState<
  TCountryState = unknown,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
> {
  readonly campaign: CampaignMetadata;
  readonly countries: ReadonlyMap<CountryId, TCountryState>;
  readonly provinces: ReadonlyMap<ProvinceId, TProvinceState>;
  readonly units: ReadonlyMap<UnitId, TUnitState>;
  readonly wars: ReadonlyMap<WarId, TWarState>;
  readonly treaties: ReadonlyMap<TreatyId, TTreatyState>;
  readonly rngStreams: ReadonlyMap<string, RngStreamState>;
  readonly eventCursor: number;
}
