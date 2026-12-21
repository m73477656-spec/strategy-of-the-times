import {
  createRng,
  forkRng,
  nextUint64,
  type RngState
} from "./rng";
import {
  appendEvent,
  EventLedgerIntegrityError,
  type EventLedger,
  type GameEvent
} from "./events";
import {
  orderSimulationSystems,
  systemRunsOnDay,
  type SimulationResource,
  type SimulationSystem
} from "./scheduler";
import type {
  CampaignId,
  CountryId,
  ProvinceId,
  TreatyId,
  UnitId,
  WarId
} from "../domain/ids";
import type { RngStreamState, WorldState } from "../domain/world-state";

export interface TickResult<
  TCountryState = unknown,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
> {
  readonly state: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >;
  readonly eventLedger: EventLedger;
  readonly executedSystemIds: readonly string[];
}

export class SimulationSystemExecutionError extends Error {
  readonly systemId: string;
  readonly originalError: unknown;

  constructor(systemId: string, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`Simulation system "${systemId}" failed: ${detail}`);
    this.name = "SimulationSystemExecutionError";
    this.systemId = systemId;
    this.originalError = cause;
  }
}

function assertCampaignConsistency(
  state: WorldState,
  eventLedger: EventLedger
): void {
  if (state.campaign.campaignId !== eventLedger.campaignId) {
    throw new EventLedgerIntegrityError(
      "World state and event ledger must belong to the same campaign."
    );
  }

  if (
    !Number.isSafeInteger(state.campaign.day) ||
    state.campaign.day < 0 ||
    !Number.isSafeInteger(state.campaign.revision) ||
    state.campaign.revision < 0 ||
    !Number.isSafeInteger(state.eventCursor) ||
    state.eventCursor < 0
  ) {
    throw new RangeError("Campaign day, revision and event cursor must be non-negative safe integers.");
  }

  if (eventLedger.nextSequence !== state.eventCursor + 1) {
    throw new EventLedgerIntegrityError(
      "World state event cursor and event ledger sequence are out of sync."
    );
  }
}

function freezeEntity<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) {
    return value;
  }

  for (const child of Object.values(value as Record<string, unknown>)) {
    freezeEntity(child);
  }

  return Object.freeze(value);
}

function assertWritePermission(
  systemId: string,
  writes: readonly SimulationResource[],
  resource: SimulationResource
): void {
  if (!writes.includes(resource)) {
    throw new Error(
      `System ${systemId} wrote "${resource}" without declaring it in writes.`
    );
  }
}

function assertExistingKey<K, V>(
  map: ReadonlyMap<K, V>,
  key: K,
  resource: string
): void {
  if (!map.has(key)) {
    throw new Error(`Cannot update missing ${resource} entity: ${String(key)}.`);
  }
}

function freezeRngState(state: RngState): RngStreamState {
  return Object.freeze({
    algorithm: state.algorithm,
    seedExpansion: state.seedExpansion,
    forkAlgorithm: state.forkAlgorithm,
    words: state.words
  });
}

function updateWorldState<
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
  changes: {
    countries?: ReadonlyMap<CountryId, TCountryState>;
    provinces?: ReadonlyMap<ProvinceId, TProvinceState>;
    units?: ReadonlyMap<UnitId, TUnitState>;
    wars?: ReadonlyMap<WarId, TWarState>;
    treaties?: ReadonlyMap<TreatyId, TTreatyState>;
    rngStreams?: ReadonlyMap<string, RngStreamState>;
    eventCursor?: number;
  }
): WorldState<TCountryState, TProvinceState, TUnitState, TWarState, TTreatyState> {
  return Object.freeze({ ...state, ...changes });
}

/**
 * Advances one deterministic campaign day.
 *
 * Every system writes into local staged maps and an immutable event ledger.
 * If any system fails, no new state is returned and the supplied inputs remain
 * unchanged. Earlier systems/phases become visible to later systems in the
 * scheduler order. A successful day is committed as one revision.
 */
export function advanceOneDay<
  TCountryState,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
>(
  initialState: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >,
  initialEventLedger: EventLedger,
  systems: readonly SimulationSystem<TCountryState>[]
): TickResult<TCountryState, TProvinceState, TUnitState, TWarState, TTreatyState> {
  assertCampaignConsistency(initialState, initialEventLedger);

  if (
    initialState.campaign.day === Number.MAX_SAFE_INTEGER ||
    initialState.campaign.revision === Number.MAX_SAFE_INTEGER
  ) {
    throw new RangeError("Campaign day or revision cannot be incremented safely.");
  }

  const nextTick = initialState.campaign.day + 1;
  const orderedSystems = orderSimulationSystems(systems);

  let workingState = initialState;
  let workingEventLedger = initialEventLedger;
  const executedSystemIds: string[] = [];

  for (const system of orderedSystems) {
    if (
      !systemRunsOnDay(system, nextTick, workingEventLedger.events)
    ) {
      continue;
    }

    const countryUpdates = new Map<CountryId, TCountryState>();
    const provinceUpdates = new Map<ProvinceId, TProvinceState>();
    const unitUpdates = new Map<UnitId, TUnitState>();
    const warUpdates = new Map<WarId, TWarState>();
    const treatyUpdates = new Map<TreatyId, TTreatyState>();

    let randomState: RngState | undefined;
    let randomUsed = false;

    const streamKey = system.rngStreamKey ?? system.id;
    if (!streamKey || streamKey.length > 256) {
      throw new SimulationSystemExecutionError(
        system.id,
        new TypeError("RNG stream key must contain 1–256 characters.")
      );
    }

    const existingRandomState = workingState.rngStreams.get(streamKey);
    randomState = existingRandomState
      ? (existingRandomState as RngState)
      : forkRng(createRng(workingState.campaign.seed), streamKey);

    const random = Object.freeze({
      nextUint64: (): bigint => {
        if (!randomState) {
          throw new Error("RNG stream was not initialized.");
        }
        const [value, nextState] = nextUint64(randomState);
        randomState = nextState;
        randomUsed = true;
        return value;
      }
    });

    const writer = {
      setCountryState: (id: CountryId, value: TCountryState): void => {
        assertWritePermission(system.id, system.writes, "countries");
        assertExistingKey(workingState.countries, id, "country");
        countryUpdates.set(id, freezeEntity(value));
      },
      setProvinceState: (id: ProvinceId, value: unknown): void => {
        assertWritePermission(system.id, system.writes, "provinces");
        assertExistingKey(workingState.provinces, id, "province");
        provinceUpdates.set(id, freezeEntity(value) as TProvinceState);
      },
      setUnitState: (id: UnitId, value: unknown): void => {
        assertWritePermission(system.id, system.writes, "units");
        assertExistingKey(workingState.units, id, "unit");
        unitUpdates.set(id, freezeEntity(value) as TUnitState);
      },
      setWarState: (id: WarId, value: unknown): void => {
        assertWritePermission(system.id, system.writes, "wars");
        assertExistingKey(workingState.wars, id, "war");
        warUpdates.set(id, freezeEntity(value) as TWarState);
      },
      setTreatyState: (id: TreatyId, value: unknown): void => {
        assertWritePermission(system.id, system.writes, "treaties");
        assertExistingKey(workingState.treaties, id, "treaty");
        treatyUpdates.set(id, freezeEntity(value) as TTreatyState);
      },
      emitEvent: (event: GameEvent): void => {
        assertWritePermission(system.id, system.writes, "events");
        if (
          event.tick !== nextTick ||
          event.sourceSystem !== system.id ||
          event.rulesetVersion !== workingState.campaign.rulesetVersion
        ) {
          throw new EventLedgerIntegrityError(
            `System ${system.id} emitted an event with an invalid tick, source or ruleset version.`
          );
        }
        workingEventLedger = appendEvent(workingEventLedger, event);
      }
    };

    try {
      system.run(
        workingState,
        Object.freeze({
          tick: nextTick,
          writer,
          random
        })
      );
    } catch (error) {
      throw new SimulationSystemExecutionError(system.id, error);
    }

    if (
      countryUpdates.size ||
      provinceUpdates.size ||
      unitUpdates.size ||
      warUpdates.size ||
      treatyUpdates.size ||
      randomUsed ||
      workingEventLedger.nextSequence - 1 !== workingState.eventCursor
    ) {
      const nextState: {
        countries?: ReadonlyMap<CountryId, TCountryState>;
        provinces?: ReadonlyMap<ProvinceId, TProvinceState>;
        units?: ReadonlyMap<UnitId, TUnitState>;
        wars?: ReadonlyMap<WarId, TWarState>;
        treaties?: ReadonlyMap<TreatyId, TTreatyState>;
        rngStreams?: ReadonlyMap<string, RngStreamState>;
        eventCursor?: number;
      } = {};

      if (countryUpdates.size) {
        const updated = new Map(workingState.countries);
        for (const [id, value] of countryUpdates) updated.set(id, value);
        nextState.countries = updated;
      }
      if (provinceUpdates.size) {
        const updated = new Map(workingState.provinces);
        for (const [id, value] of provinceUpdates) updated.set(id, value);
        nextState.provinces = updated;
      }
      if (unitUpdates.size) {
        const updated = new Map(workingState.units);
        for (const [id, value] of unitUpdates) updated.set(id, value);
        nextState.units = updated;
      }
      if (warUpdates.size) {
        const updated = new Map(workingState.wars);
        for (const [id, value] of warUpdates) updated.set(id, value);
        nextState.wars = updated;
      }
      if (treatyUpdates.size) {
        const updated = new Map(workingState.treaties);
        for (const [id, value] of treatyUpdates) updated.set(id, value);
        nextState.treaties = updated;
      }
      if (randomUsed && randomState) {
        const updated = new Map(workingState.rngStreams);
        updated.set(streamKey, freezeRngState(randomState));
        nextState.rngStreams = updated;
      }
      if (workingEventLedger.nextSequence - 1 !== workingState.eventCursor) {
        nextState.eventCursor = workingEventLedger.nextSequence - 1;
      }

      workingState = updateWorldState(workingState, nextState);
    }

    executedSystemIds.push(system.id);
  }

  const finalState = Object.freeze({
    ...workingState,
    campaign: Object.freeze({
      ...workingState.campaign,
      day: nextTick,
      revision: workingState.campaign.revision + 1
    }),
    eventCursor: workingEventLedger.nextSequence - 1
  });

  return Object.freeze({
    state: finalState,
    eventLedger: workingEventLedger,
    executedSystemIds: Object.freeze(executedSystemIds)
  });
}
