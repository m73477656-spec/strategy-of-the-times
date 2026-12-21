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
  isSystemDue,
  sortSimulationSystems,
  type SimulationRandom,
  type SimulationResource,
  type SimulationStateWriter,
  type SimulationSystem
} from "./scheduler";
import { assertWorldStateInvariants } from "./invariants";
import type {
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

function freezeEntity<T>(value: T): T {
  if (
    typeof value !== "object" ||
    value === null ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  for (const child of Object.values(value as Record<string, unknown>)) {
    freezeEntity(child);
  }

  return Object.freeze(value);
}

function assertPermission(
  systemId: string,
  declarations: readonly SimulationResource[],
  resource: SimulationResource,
  access: "read" | "write"
): void {
  if (!declarations.includes(resource)) {
    throw new Error(
      `System ${systemId} attempted an undeclared ${access} of "${resource}".`
    );
  }
}

function assertExistingKey<K, V>(
  map: ReadonlyMap<K, V>,
  key: K,
  resource: string
): void {
  if (!map.has(key)) {
    throw new Error(
      `Cannot update missing ${resource} entity: ${String(key)}.`
    );
  }
}

function createReadonlyMapView<K, V>(
  source: ReadonlyMap<K, V>,
  systemId: string,
  resource: SimulationResource
): ReadonlyMap<K, V> {
  let proxy: ReadonlyMap<K, V>;

  proxy = new Proxy(source as Map<K, V>, {
    get(target, property) {
      if (
        property === "set" ||
        property === "delete" ||
        property === "clear"
      ) {
        return (): never => {
          throw new Error(
            `System ${systemId} attempted to mutate read-only resource "${resource}".`
          );
        };
      }

      if (property === "forEach") {
        return (
          callback: (value: V, key: K, map: ReadonlyMap<K, V>) => void,
          thisArg?: unknown
        ): void => {
          target.forEach((value, key) =>
            callback.call(thisArg, value, key, proxy)
          );
        };
      }

      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });

  return proxy;
}

function createSystemReadView<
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
  systemId: string,
  reads: readonly SimulationResource[]
): WorldState<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  const resourceByProperty: Readonly<Record<string, SimulationResource>> = {
    campaign: "campaign",
    countries: "countries",
    provinces: "provinces",
    units: "units",
    wars: "wars",
    treaties: "treaties",
    rngStreams: "rngStreams",
    eventCursor: "events"
  };

  // A fresh shallow target keeps its own descriptors configurable, so the
  // proxy may safely return guarded ReadonlyMap views even after prior phases
  // have frozen the committed WorldState object.
  return new Proxy({ ...state }, {
    get(target, property, receiver) {
      if (typeof property === "string") {
        const resource = resourceByProperty[property];

        if (resource && !reads.includes(resource)) {
          throw new Error(
            `System ${systemId} attempted an undeclared read of "${resource}".`
          );
        }

        const value = Reflect.get(target, property, receiver);

        if (
          resource &&
          resource !== "campaign" &&
          resource !== "events" &&
          value instanceof Map
        ) {
          return createReadonlyMapView(value, systemId, resource);
        }

        return value;
      }

      return Reflect.get(target, property, receiver);
    },
    set(_target, property) {
      throw new Error(
        `System ${systemId} attempted direct mutation of state property "${String(property)}". Use the staged writer.`
      );
    },
    deleteProperty(_target, property) {
      throw new Error(
        `System ${systemId} attempted direct deletion of state property "${String(property)}". Use the staged writer.`
      );
    }
  });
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
): WorldState<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  return Object.freeze({ ...state, ...changes });
}

/**
 * Advances one deterministic campaign day.
 *
 * Each system writes to local staged entity maps and an immutable event ledger.
 * If any phase fails, no new state is returned and supplied inputs remain
 * unchanged. Systems execute in scheduler order; staged outputs are visible to
 * later systems. State, RNG and event cursor commit as one new revision.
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
  systems: readonly SimulationSystem<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >[]
): TickResult<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  assertWorldStateInvariants(initialState, initialEventLedger);

  if (
    initialState.campaign.day === Number.MAX_SAFE_INTEGER ||
    initialState.campaign.revision === Number.MAX_SAFE_INTEGER
  ) {
    throw new RangeError(
      "Campaign day or revision cannot be incremented safely."
    );
  }

  const nextTick = initialState.campaign.day + 1;
  const orderedSystems = sortSimulationSystems(systems);

  let workingState = initialState;
  let workingEventLedger = initialEventLedger;
  const executedSystemIds: string[] = [];

  for (const system of orderedSystems) {
    const majorEventsThisTick = workingEventLedger.events
      .filter((event) => event.tick === nextTick)
      .map((event) => event.eventType);

    if (!isSystemDue(system, nextTick, majorEventsThisTick)) {
      continue;
    }

    const countryUpdates = new Map<CountryId, TCountryState>();
    const provinceUpdates = new Map<ProvinceId, TProvinceState>();
    const unitUpdates = new Map<UnitId, TUnitState>();
    const warUpdates = new Map<WarId, TWarState>();
    const treatyUpdates = new Map<TreatyId, TTreatyState>();

    const streamKey = system.rngStreamKey ?? system.id;
    let randomState: RngState | undefined;
    let randomUsed = false;

    const ensureRandomState = (access: "read" | "write"): RngState => {
      assertPermission(system.id, system.reads, "rngStreams", "read");
      if (access === "write") {
        assertPermission(system.id, system.writes, "rngStreams", "write");
      }

      if (!randomState) {
        const persistedRng = workingState.rngStreams.get(streamKey);
        randomState = persistedRng
          ? (persistedRng as RngState)
          : forkRng(createRng(workingState.campaign.seed), streamKey);
      }

      return randomState;
    };

    const random: SimulationRandom = Object.freeze({
      nextUint64: (): bigint => {
        const currentRandomState = ensureRandomState("write");
        const [value, nextState] = nextUint64(currentRandomState);
        randomState = nextState;
        randomUsed = true;
        return value;
      },
      snapshot: (): RngStreamState =>
        freezeRngState(ensureRandomState("read"))
    });

    const writer: SimulationStateWriter<
      TCountryState,
      TProvinceState,
      TUnitState,
      TWarState,
      TTreatyState
    > = {
      setCountryState: (id, value): void => {
        assertPermission(system.id, system.writes, "countries", "write");
        assertExistingKey(workingState.countries, id, "country");
        countryUpdates.set(id, freezeEntity(value));
      },
      setProvinceState: (id, value): void => {
        assertPermission(system.id, system.writes, "provinces", "write");
        assertExistingKey(workingState.provinces, id, "province");
        provinceUpdates.set(id, freezeEntity(value));
      },
      setUnitState: (id, value): void => {
        assertPermission(system.id, system.writes, "units", "write");
        assertExistingKey(workingState.units, id, "unit");
        unitUpdates.set(id, freezeEntity(value));
      },
      setWarState: (id, value): void => {
        assertPermission(system.id, system.writes, "wars", "write");
        assertExistingKey(workingState.wars, id, "war");
        warUpdates.set(id, freezeEntity(value));
      },
      setTreatyState: (id, value): void => {
        assertPermission(system.id, system.writes, "treaties", "write");
        assertExistingKey(workingState.treaties, id, "treaty");
        treatyUpdates.set(id, freezeEntity(value));
      },
      emitEvent: (event: GameEvent): void => {
        assertPermission(system.id, system.writes, "events", "write");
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
      const systemState = createSystemReadView(
        workingState,
        system.id,
        system.reads
      );
      system.run(
        systemState,
        Object.freeze({
          tick: nextTick,
          phase: system.phase,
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
      const changes: {
        countries?: ReadonlyMap<CountryId, TCountryState>;
        provinces?: ReadonlyMap<ProvinceId, TProvinceState>;
        units?: ReadonlyMap<UnitId, TUnitState>;
        wars?: ReadonlyMap<WarId, TWarState>;
        treaties?: ReadonlyMap<TreatyId, TTreatyState>;
        rngStreams?: ReadonlyMap<string, RngStreamState>;
        eventCursor?: number;
      } = {};

      if (countryUpdates.size > 0) {
        const updated = new Map(workingState.countries);
        for (const [id, value] of countryUpdates) updated.set(id, value);
        changes.countries = updated;
      }

      if (provinceUpdates.size > 0) {
        const updated = new Map(workingState.provinces);
        for (const [id, value] of provinceUpdates) updated.set(id, value);
        changes.provinces = updated;
      }

      if (unitUpdates.size > 0) {
        const updated = new Map(workingState.units);
        for (const [id, value] of unitUpdates) updated.set(id, value);
        changes.units = updated;
      }

      if (warUpdates.size > 0) {
        const updated = new Map(workingState.wars);
        for (const [id, value] of warUpdates) updated.set(id, value);
        changes.wars = updated;
      }

      if (treatyUpdates.size > 0) {
        const updated = new Map(workingState.treaties);
        for (const [id, value] of treatyUpdates) updated.set(id, value);
        changes.treaties = updated;
      }

      if (randomUsed) {
        const updated = new Map(workingState.rngStreams);
        updated.set(streamKey, random.snapshot());
        changes.rngStreams = updated;
      }

      if (workingEventLedger.nextSequence - 1 !== workingState.eventCursor) {
        changes.eventCursor = workingEventLedger.nextSequence - 1;
      }

      workingState = updateWorldState(workingState, changes);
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
  }) as WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >;

  assertWorldStateInvariants(finalState, workingEventLedger);

  return Object.freeze({
    state: finalState,
    eventLedger: workingEventLedger,
    executedSystemIds: Object.freeze(executedSystemIds)
  });
}
