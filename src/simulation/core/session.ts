import {
  createActorKnowledgeReadModel,
  normalizeActorKnowledgeEntries,
  type ActorKnowledgeEntry,
  type ActorKnowledgeReadModel
} from "../domain/actor-knowledge";
import type { ActorId, CampaignId } from "../domain/ids";
import {
  createCommandLedger,
  applyCommand,
  type CommandLedger,
  type CommandResult,
  type GameCommand
} from "./commands";
import {
  createEventLedger,
  type EventLedger,
  type GameEvent
} from "./events";
import { hashWorldState } from "./hash";
import {
  assertWorldStateInvariants
} from "./invariants";
import { advanceOneDay } from "./tick";
import type { SimulationSystem } from "./scheduler";
import type { WorldState } from "../domain/world-state";

export interface CampaignSession {
  readonly campaignId: CampaignId;
  readonly day: number;
  readonly revision: number;
}

export interface CampaignConfig<
  TCountryState = unknown,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
> {
  readonly initialState: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >;
  readonly systems?: readonly SimulationSystem<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >[];
  readonly actorKnowledgeEntries?: readonly ActorKnowledgeEntry[];
  readonly eventLedger?: EventLedger;
  readonly commandLedger?: CommandLedger;
}

export interface CampaignSnapshot {
  readonly campaignId: CampaignId;
  readonly day: number;
  readonly revision: number;
  readonly actorId: ActorId;
  readonly rulesetVersion: string;
  readonly worldBaselineVersion: string;
  readonly contentVersion: string;
  readonly knowledge: ActorKnowledgeReadModel;
  readonly events: readonly GameEvent[];
}

export interface AdvanceDaysResult {
  readonly daysAdvanced: number;
  readonly day: number;
  readonly revision: number;
  readonly stateHash: string;
}

interface SessionInternal {
  state: WorldState<unknown, unknown, unknown, unknown, unknown>;
  eventLedger: EventLedger;
  commandLedger: CommandLedger;
  systems: readonly SimulationSystem<
    unknown,
    unknown,
    unknown,
    unknown,
    unknown
  >[];
  actorKnowledgeEntries: readonly ActorKnowledgeEntry[];
}

const sessionState = new WeakMap<CampaignSession, SessionInternal>();

function cloneData<T>(
  value: T,
  ancestors: WeakSet<object> = new WeakSet<object>()
): T {
  if (typeof value !== "object" || value === null) {
    if (
      typeof value === "function" ||
      typeof value === "symbol" ||
      (typeof value === "number" && !Number.isFinite(value))
    ) {
      throw new TypeError("Authoritative campaign data must be finite serializable values.");
    }

    return value;
  }

  if (ancestors.has(value)) {
    throw new TypeError("Authoritative campaign data cannot contain cycles.");
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return Object.freeze(value.map((entry) => cloneData(entry, ancestors))) as T;
    }

    if (value instanceof Map) {
      const clone = new Map<unknown, unknown>();
      for (const [key, entry] of value) {
        clone.set(cloneData(key, ancestors), cloneData(entry, ancestors));
      }
      return clone as T;
    }

    if (value instanceof Set) {
      const clone = new Set<unknown>();
      for (const entry of value) {
        clone.add(cloneData(entry, ancestors));
      }
      return clone as T;
    }

    if (value instanceof Date) {
      throw new TypeError("Store campaign dates as deterministic UTC day offsets, not Date objects.");
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("Authoritative campaign data must use plain objects.");
    }

    const clone: Record<string, unknown> =
      prototype === null ? Object.create(null) as Record<string, unknown> : {};

    for (const key of Object.keys(value as Record<string, unknown>)) {
      clone[key] = cloneData(
        (value as Record<string, unknown>)[key],
        ancestors
      );
    }

    return Object.freeze(clone) as T;
  } finally {
    ancestors.delete(value);
  }
}

function cloneMap<K, V>(source: ReadonlyMap<K, V>): ReadonlyMap<K, V> {
  return new Map(
    [...source.entries()].map(([key, value]) => [
      cloneData(key),
      cloneData(value)
    ])
  );
}

function cloneWorldState<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
>(
  source: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >
): WorldState<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  return Object.freeze({
    campaign: cloneData(source.campaign),
    countries: cloneMap(source.countries),
    provinces: cloneMap(source.provinces),
    units: cloneMap(source.units),
    wars: cloneMap(source.wars),
    treaties: cloneMap(source.treaties),
    rngStreams: cloneMap(source.rngStreams),
    eventCursor: source.eventCursor
  });
}

function cloneEventLedger(source: EventLedger): EventLedger {
  return Object.freeze({
    campaignId: source.campaignId,
    nextSequence: source.nextSequence,
    events: Object.freeze(source.events.map((event) => cloneData(event)))
  });
}

function cloneCommandLedger(source: CommandLedger): CommandLedger {
  return Object.freeze({
    campaignId: source.campaignId,
    receiptsByIdempotencyKey: cloneMap(source.receiptsByIdempotencyKey),
    idempotencyKeyByCommandId: cloneMap(source.idempotencyKeyByCommandId)
  });
}

function getInternal(session: CampaignSession): SessionInternal {
  const internal = sessionState.get(session);
  if (!internal) {
    throw new TypeError("Campaign session was not created by this engine instance.");
  }

  return internal;
}

export function createCampaign<
  TCountryState,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
>(
  config: CampaignConfig<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >
): CampaignSession {
  const initialState = cloneWorldState(config.initialState);
  const campaignId = initialState.campaign.campaignId;
  const eventLedger = config.eventLedger
    ? cloneEventLedger(config.eventLedger)
    : createEventLedger(campaignId, initialState.eventCursor + 1);
  const commandLedger = config.commandLedger
    ? cloneCommandLedger(config.commandLedger)
    : createCommandLedger(campaignId);

  const actorKnowledgeEntries = normalizeActorKnowledgeEntries(
    config.actorKnowledgeEntries ?? []
  );
  const systems = Object.freeze([...(config.systems ?? [])]);

  if (
    eventLedger.campaignId !== campaignId ||
    commandLedger.campaignId !== campaignId
  ) {
    throw new TypeError("Campaign, event ledger and command ledger IDs must match.");
  }

  assertWorldStateInvariants(initialState, eventLedger);

  const internal: SessionInternal = {
    state: initialState as unknown as WorldState<
      unknown,
      unknown,
      unknown,
      unknown,
      unknown
    >,
    eventLedger,
    commandLedger,
    systems: systems as unknown as SessionInternal["systems"],
    actorKnowledgeEntries
  };

  const session = {} as CampaignSession;
  Object.defineProperties(session, {
    campaignId: {
      enumerable: true,
      get: () => internal.state.campaign.campaignId
    },
    day: {
      enumerable: true,
      get: () => internal.state.campaign.day
    },
    revision: {
      enumerable: true,
      get: () => internal.state.campaign.revision
    }
  });

  sessionState.set(session, internal);
  return Object.freeze(session);
}

/** Applies a validated command and keeps the full state behind the session boundary. */
export function submitCommand(
  session: CampaignSession,
  command: GameCommand
): CommandResult {
  const internal = getInternal(session);
  const applied = applyCommand(
    internal.state,
    command,
    internal.commandLedger,
    internal.eventLedger
  );

  internal.state = applied.state;
  internal.commandLedger = applied.commandLedger;
  internal.eventLedger = applied.eventLedger;

  return applied.result;
}

/**
 * Advances complete daily commits. If day N fails, all earlier days in this
 * request remain committed, while the failing day is rolled back atomically.
 */
export function advanceDays(
  session: CampaignSession,
  days: number
): AdvanceDaysResult {
  if (!Number.isSafeInteger(days) || days < 0) {
    throw new RangeError("Days to advance must be a non-negative safe integer.");
  }

  const internal = getInternal(session);
  const startDay = internal.state.campaign.day;

  for (let index = 0; index < days; index += 1) {
    const tick = advanceOneDay(
      internal.state,
      internal.eventLedger,
      internal.systems
    );

    internal.state = tick.state;
    internal.eventLedger = tick.eventLedger;
  }

  return Object.freeze({
    daysAdvanced: internal.state.campaign.day - startDay,
    day: internal.state.campaign.day,
    revision: internal.state.campaign.revision,
    stateHash: hashWorldState(internal.state)
  });
}

/** Returns the actor-scoped view only; raw WorldState and WorldBaseline never cross this boundary. */
export function getSnapshot(
  session: CampaignSession,
  actorId: ActorId
): CampaignSnapshot {
  const internal = getInternal(session);
  const { campaign } = internal.state;

  const knowledge = createActorKnowledgeReadModel(
    internal.actorKnowledgeEntries,
    actorId,
    campaign.day
  );

  const visibleEvents = internal.eventLedger.events.filter((event) => {
    if (event.visibility === "public") {
      return true;
    }

    return (
      event.visibility === "actor" &&
      event.visibleToActorIds?.includes(actorId) === true
    );
  });

  return Object.freeze({
    campaignId: campaign.campaignId,
    day: campaign.day,
    revision: campaign.revision,
    actorId,
    rulesetVersion: campaign.rulesetVersion,
    worldBaselineVersion: campaign.worldBaselineVersion,
    contentVersion: campaign.contentVersion,
    knowledge,
    events: Object.freeze(visibleEvents)
  });
}
