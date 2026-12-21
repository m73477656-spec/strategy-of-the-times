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
  type StateResource,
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
  if (typeof value !== "object" || value === null) {
    return value;
  }

  if (value instanceof Map) {
    for (const [key, entryValue] of value) {
      freezeEntity(key);
      freezeEntity(entryValue);
    }
    return Object.isFrozen(value) ? value : Object.freeze(value);
  }

  if (value instanceof Set) {
    for (const entryValue of value) {
      freezeEntity(entryValue);
    }
    return Object.isFrozen(value) ? value : Object.freeze(value);
  }

  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor && "value" in descriptor) {
      freezeEntity(descriptor.value);
    }
  }

  return Object.isFrozen(value) ? value : Object.freeze(value);
}

function readonlyMutationError(systemId: string, resource: StateResource): never {
  throw new Error(
    `System ${systemId} attempted to mutate read-only resource "${resource}".`
  );
}

/**
 * Returns a deeply read-only view over entity data. Plain objects and arrays
 * are copied into proxy targets, so frozen source objects do not violate Proxy
 * invariants when nested values are wrapped. Map/Set accessors are bound to
 * their internal targets while all values are recursively wrapped.
 */
function createReadonlyValue<T>(
  value: T,
  systemId: string,
  resource: StateResource,
  cache: WeakMap<object, unknown> = new WeakMap<object, unknown>()
): T {
  if (typeof value !== "object" || value === null) {
    return value;
  }

  const source = value as object;
  const cached = cache.get(source);
  if (cached !== undefined) {
    return cached as T;
  }

  if (value instanceof Map) {
    const target = value as Map<unknown, unknown>;
    let proxy: Map<unknown, unknown>;

    proxy = new Proxy(target, {
      get(map, property) {
        if (property === "set" || property === "delete" || property === "clear") {
          return (): never => readonlyMutationError(systemId, resource);
        }

        if (property === "get") {
          return (key: unknown): unknown =>
            createReadonlyValue(map.get(key), systemId, resource, cache);
        }

        if (property === "entries" || property === Symbol.iterator) {
          return function* (): IterableIterator<[unknown, unknown]> {
            for (const [key, entryValue] of map.entries()) {
              yield [
                createReadonlyValue(key, systemId, resource, cache),
                createReadonlyValue(entryValue, systemId, resource, cache)
              ];
            }
          };
        }

        if (property === "keys") {
          return function* (): IterableIterator<unknown> {
            for (const key of map.keys()) {
              yield createReadonlyValue(key, systemId, resource, cache);
            }
          };
        }

        if (property === "values") {
          return function* (): IterableIterator<unknown> {
            for (const entryValue of map.values()) {
              yield createReadonlyValue(entryValue, systemId, resource, cache);
            }
          };
        }

        if (property === "forEach") {
          return (
            callback: (entryValue: unknown, key: unknown, map: ReadonlyMap<unknown, unknown>) => void,
            thisArg?: unknown
          ): void => {
            map.forEach((entryValue, key) => {
              callback.call(
                thisArg,
                createReadonlyValue(entryValue, systemId, resource, cache),
                createReadonlyValue(key, systemId, resource, cache),
                proxy
              );
            });
          };
        }

        const member = Reflect.get(map, property, map);
        return typeof member === "function" ? member.bind(map) : member;
      },
      set() {
        return readonlyMutationError(systemId, resource);
      },
      deleteProperty() {
        return readonlyMutationError(systemId, resource);
      },
      defineProperty() {
        return readonlyMutationError(systemId, resource);
      },
      setPrototypeOf() {
        return readonlyMutationError(systemId, resource);
      }
    });

    cache.set(source, proxy);
    return proxy as T;
  }

  if (value instanceof Set) {
    const target = value as Set<unknown>;
    let proxy: Set<unknown>;

    proxy = new Proxy(target, {
      get(set, property) {
        if (property === "add" || property === "delete" || property === "clear") {
          return (): never => readonlyMutationError(systemId, resource);
        }

        if (
          property === "values" ||
          property === "keys" ||
          property === Symbol.iterator
        ) {
          return function* (): IterableIterator<unknown> {
            for (const entryValue of set.values()) {
              yield createReadonlyValue(entryValue, systemId, resource, cache);
            }
          };
        }

        if (property === "entries") {
          return function* (): IterableIterator<[unknown, unknown]> {
            for (const entryValue of set.values()) {
              const wrapped = createReadonlyValue(entryValue, systemId, resource, cache);
              yield [wrapped, wrapped];
            }
          };
        }

        if (property === "forEach") {
          return (
            callback: (entryValue: unknown, key: unknown, set: ReadonlySet<unknown>) => void,
            thisArg?: unknown
          ): void => {
            set.forEach((entryValue) => {
              const wrapped = createReadonlyValue(entryValue, systemId, resource, cache);
              callback.call(thisArg, wrapped, wrapped, proxy);
            });
          };
        }

        const member = Reflect.get(set, property, set);
        return typeof member === "function" ? member.bind(set) : member;
      },
      set() {
        return readonlyMutationError(systemId, resource);
      },
      deleteProperty() {
        return readonlyMutationError(systemId, resource);
      },
      defineProperty() {
        return readonlyMutationError(systemId, resource);
      },
      setPrototypeOf() {
        return readonlyMutationError(systemId, resource);
      }
    });

    cache.set(source, proxy);
    return proxy as T;
  }

  const target: object = Array.isArray(value)
    ? []
    : Object.create(Object.getPrototypeOf(source)) as object;
  let proxy: object;

  proxy = new Proxy(target, {
    set() {
      return readonlyMutationError(systemId, resource);
    },
    deleteProperty() {
      return readonlyMutationError(systemId, resource);
    },
    defineProperty() {
      return readonlyMutationError(systemId, resource);
    },
    setPrototypeOf() {
      return readonlyMutationError(systemId, resource);
    }
  });

  cache.set(source, proxy);

  for (const key of Reflect.ownKeys(source)) {
    if (Array.isArray(value) && key === "length") {
      continue;
    }

    const descriptor = Object.getOwnPropertyDescriptor(source, key);
    if (!descriptor) {
      continue;
    }

    const childValue =
      "value" in descriptor
        ? descriptor.value
        : Reflect.get(source, key, source);

    Object.defineProperty(target, key, {
      configurable: true,
      enumerable: descriptor.enumerable,
      writable: true,
      value: createReadonlyValue(childValue, systemId, resource, cache)
    });
  }

  if (Array.isArray(value)) {
    (target as unknown[]).length = value.length;
  }

  return proxy as T;
}

function assertPermission(
  systemId: string,
  declarations: readonly StateResource[],
  resource: StateResource,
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

type ReadonlyValueCache = WeakMap<object, unknown>;

function createReadonlyValue<T>(
  value: T,
  systemId: string,
  resource: StateResource,
  cache: ReadonlyValueCache
): T {
  if (typeof value !== "object" || value === null) {
    return value;
  }

  const source = value as object;
  const cached = cache.get(source);
  if (cached !== undefined) {
    return cached as T;
  }

  if (value instanceof Map) {
    return createReadonlyMapView(value, systemId, resource, cache) as T;
  }

  if (value instanceof Set) {
    return createReadonlySetView(value, systemId, resource, cache) as T;
  }

  if (value instanceof Date) {
    const clone = new Date(value.getTime());
    Object.freeze(clone);
    cache.set(source, clone);
    return clone as T;
  }

  if (Array.isArray(value)) {
    const clone: unknown[] = [];
    cache.set(source, clone);

    for (const entry of value) {
      clone.push(createReadonlyValue(entry, systemId, resource, cache));
    }

    const frozen = Object.freeze(clone);
    cache.set(source, frozen);
    return frozen as T;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError(
      `System ${systemId} read unsupported mutable value in "${resource}".`
    );
  }

  const clone: Record<string, unknown> =
    prototype === null ? Object.create(null) as Record<string, unknown> : {};

  cache.set(source, clone);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    clone[key] = createReadonlyValue(
      (value as Record<string, unknown>)[key],
      systemId,
      resource,
      cache
    );
  }

  const frozen = Object.freeze(clone);
  cache.set(source, frozen);
  return frozen as T;
}

function createReadonlyMapView<K, V>(
  source: ReadonlyMap<K, V>,
  systemId: string,
  resource: StateResource,
  valueCache: ReadonlyValueCache = new WeakMap<object, unknown>()
): ReadonlyMap<K, V> {
  const proxy: ReadonlyMap<K, V> = new Proxy(source as Map<K, V>, {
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

      if (property === "get") {
        return (key: K): V | undefined =>
          createReadonlyValue(target.get(key), systemId, resource, valueCache);
      }

      if (property === "values") {
        return function* values(): IterableIterator<V> {
          for (const value of target.values()) {
            yield createReadonlyValue(value, systemId, resource, valueCache);
          }
        };
      }

      if (property === "entries" || property === Symbol.iterator) {
        return function* entries(): IterableIterator<[K, V]> {
          for (const [key, value] of target.entries()) {
            yield [
              key,
              createReadonlyValue(value, systemId, resource, valueCache)
            ];
          }
        };
      }

      if (property === "forEach") {
        return (
          callback: (value: V, key: K, map: ReadonlyMap<K, V>) => void,
          thisArg?: unknown
        ): void => {
          target.forEach((value, key) =>
            callback.call(
              thisArg,
              createReadonlyValue(value, systemId, resource, valueCache),
              key,
              proxy
            )
          );
        };
      }

      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });

  valueCache.set(source as object, proxy);
  return proxy;
}

function createReadonlySetView<T>(
  source: ReadonlySet<T>,
  systemId: string,
  resource: StateResource,
  valueCache: ReadonlyValueCache
): ReadonlySet<T> {
  const proxy: ReadonlySet<T> = new Proxy(source as Set<T>, {
    get(target, property) {
      if (
        property === "add" ||
        property === "delete" ||
        property === "clear"
      ) {
        return (): never => {
          throw new Error(
            `System ${systemId} attempted to mutate read-only resource "${resource}".`
          );
        };
      }

      if (property === "values" || property === "keys" || property === Symbol.iterator) {
        return function* values(): IterableIterator<T> {
          for (const value of target.values()) {
            yield createReadonlyValue(value, systemId, resource, valueCache);
          }
        };
      }

      if (property === "entries") {
        return function* entries(): IterableIterator<[T, T]> {
          for (const value of target.values()) {
            const readonlyValue = createReadonlyValue(
              value,
              systemId,
              resource,
              valueCache
            );
            yield [readonlyValue, readonlyValue];
          }
        };
      }

      if (property === "forEach") {
        return (
          callback: (value: T, key: T, set: ReadonlySet<T>) => void,
          thisArg?: unknown
        ): void => {
          target.forEach((value) => {
            const readonlyValue = createReadonlyValue(
              value,
              systemId,
              resource,
              valueCache
            );
            callback.call(thisArg, readonlyValue, readonlyValue, proxy);
          });
        };
      }

      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });

  valueCache.set(source as object, proxy);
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
  reads: readonly StateResource[]
): WorldState<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  const resourceByProperty: Readonly<Record<string, StateResource>> = {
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
