import type { EventLedger } from "./events";
import { serializeRngState } from "./rng";
import type { WorldState } from "../domain/world-state";

export class WorldInvariantError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "WorldInvariantError";
    this.code = code;
  }
}

/**
 * Validates the O(1) campaign header and append-only ledger boundary.
 * High-cardinality entity reconciliation belongs to changed-entity/system
 * validators, not a full scan of every province on every daily tick.
 */
export function assertWorldStateInvariants<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
>(
  state: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >,
  eventLedger: EventLedger
): void {
  const { campaign } = state;

  if (!Number.isSafeInteger(campaign.day) || campaign.day < 0) {
    throw new WorldInvariantError(
      "INVALID_CAMPAIGN_DAY",
      "Campaign day must be a non-negative safe integer."
    );
  }

  if (!Number.isSafeInteger(campaign.revision) || campaign.revision < 0) {
    throw new WorldInvariantError(
      "INVALID_CAMPAIGN_REVISION",
      "Campaign revision must be a non-negative safe integer."
    );
  }

  if (
    typeof campaign.seed !== "bigint" ||
    campaign.rulesetVersion.length === 0 ||
    campaign.worldBaselineVersion.length === 0 ||
    campaign.contentVersion.length === 0
  ) {
    throw new WorldInvariantError(
      "INVALID_CAMPAIGN_METADATA",
      "Campaign seed and immutable content version metadata are required."
    );
  }

  if (
    !Number.isSafeInteger(state.eventCursor) ||
    state.eventCursor < 0 ||
    !Number.isSafeInteger(eventLedger.nextSequence) ||
    eventLedger.nextSequence < 1
  ) {
    throw new WorldInvariantError(
      "INVALID_EVENT_CURSOR",
      "World event cursor and event ledger sequence must be safe positive integers."
    );
  }

  if (eventLedger.campaignId !== campaign.campaignId) {
    throw new WorldInvariantError(
      "EVENT_CAMPAIGN_MISMATCH",
      "The event ledger belongs to a different campaign."
    );
  }

  if (eventLedger.nextSequence !== state.eventCursor + 1) {
    throw new WorldInvariantError(
      "EVENT_CURSOR_MISMATCH",
      "The WorldState event cursor and event ledger are out of sync."
    );
  }

  if (
    !state.countries ||
    !state.provinces ||
    !state.units ||
    !state.wars ||
    !state.treaties ||
    !state.rngStreams
  ) {
    throw new WorldInvariantError(
      "MISSING_STATE_INDEX",
      "All authoritative entity indexes must be present."
    );
  }

  for (const [streamKey, streamState] of state.rngStreams) {
    if (streamKey.length === 0 || streamKey.length > 256) {
      throw new WorldInvariantError(
        "INVALID_RNG_STREAM_KEY",
        "RNG stream keys must contain 1–256 characters."
      );
    }

    try {
      serializeRngState(streamState);
    } catch (error) {
      throw new WorldInvariantError(
        "INVALID_RNG_STREAM_STATE",
        error instanceof Error ? error.message : "Invalid RNG stream state."
      );
    }
  }
}
