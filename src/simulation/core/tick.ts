import {
  createRng,
  forkRng,
  nextUint64,
  type RngState
} from "./rng";
import { appendEvent, type EventLedger, type GameEvent } from "./events";
import { assertWorldStateInvariants } from "./invariants";
import {
  isSystemDue,
  sortSimulationSystems,
  type SimulationRandom,
  type SimulationStateWriter,
  type SimulationSystem,
  type SimulationSystemContext,
  type StateResource
} from "./scheduler";
import type {
  CampaignId,
  CountryId,
  ProvinceId,
  TreatyId,
  UnitId,
  WarId
} from "../domain/ids";
import type { WorldState } from "../domain/world-state";

interface StatePatches<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  readonly countries: Map<CountryId, TCountryState>;
  readonly provinces: Map<ProvinceId, TProvinceState>;
  readonly units: Map<UnitId, TUnitState>;
  readonly wars: Map<WarId, TWarState>;
  readonly treaties: Map<TreatyId, TTreatyState>;
  readonly rngStreams: Map<string, RngState>;
}

/**
 * Persistent snapshot map: an immutable delta overlay over a shared root map.
 * A tick copies only accumulated changed keys, not an entire high-cardinality
 * entity index. Reads and iteration are deterministic and insertion-order free.
 */
class SnapshotReadonlyMap<K extends string, V> implements ReadonlyMap<K, V> {
  readonly #root: ReadonlyMap<K, V>;
  readonly #delta: ReadonlyMap<K, V>;

  constructor(root: ReadonlyMap<K, V>, delta: ReadonlyMap<K, V>) {
    this.#root = root;
    this.#delta = new Map(delta);
    Object.freeze(this);
  }

  get root(): ReadonlyMap<K, V> {
    return this.#root;
  }

  get delta(): ReadonlyMap<K, V> {
    return this.#delta;
  }

  get size(): number {
    let count = this.#root.size;
    for (const key of this.#delta.keys()) {
      if (!this.#root.has(key)) {
        count += 1;
      }
    }
    return count;
  }

  get(key: K): V | undefined {
    return this.#delta.has(key) ? this.#delta.get(key) : this.#root.get(key);
  }

  has(key: K): boolean {
    return this.#delta.has(key) || this.#root.has(key);
  }

  *entries(): IterableIterator<[K, V]> {
    const keys = new Set<K>([...this.#root.keys(), ...this.#delta.keys()]);
    const sortedKeys = [...keys].sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0
    );

    for (const key of sortedKeys) {
      yield [key, this.get(key) as V];
    }
  }

  *keys(): IterableIterator<K> {
    for (const [key] of this.entries()) {
      yield key;
    }
  }

  *values(): IterableIterator<V> {
    for (const [, value] of this.entries()) {
      yield value;
    }
  }

  forEach(
    callbackfn: (value: V, key: K, map: ReadonlyMap<K, V>) => void,
    thisArg?: unknown
  ): void {
    for (const [key, value] of this.entries()) {
      callbackfn.call(thisArg, value, key, this);
    }
  }

  [Symbol.iterator](): IterableIterator<[K, V]> {
    return this.entries();
  }

  get [Symbol.toStringTag](): string {
    return "SnapshotReadonlyMap";
  }
}

class StagedReadonlyMap<K extends string, V> implements ReadonlyMap<K, V> {
  readonly #base: ReadonlyMap<K, V>;
  readonly #patches: ReadonlyMap<K, V>;
  readonly #assertReadable: () => void;

  constructor(
    base: ReadonlyMap<K, V>,
    patches: ReadonlyMap<K, V>,
    assertReadable: () => void
  ) {
    this.#base = base;
    this.#patches = patches;
    this.#assertReadable = assertReadable;
    Object.freeze(this);
  }

  get size(): number {
    this.#assertReadable();

    let result = this.#base.size;
    for (const key of this.#patches.keys()) {
      if (!this.#base.has(key)) {
        result += 1;
      }
    }

    return result;
  }

  get(key: K): V | undefined {
    this.#assertReadable();

    return this.#patches.has(key)
      ? this.#patches.get(key)
      : this.#base.get(key);
  }

  has(key: K): boolean {
    this.#assertReadable();
    return this.#patches.has(key) || this.#base.has(key);
  }

  *entries(): IterableIterator<[K, V]> {
    this.#assertReadable();

    const keys = new Set<K>([...this.#base.keys(), ...this.#patches.keys()]);
    const sortedKeys = [...keys].sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0
    );

    for (const key of sortedKeys) {
      const value = this.#patches.has(key)
        ? this.#patches.get(key)
        : this.#base.get(key);

      yield [key, value as V];
    }
  }

  *keys(): IterableIterator<K> {
    for (const [key] of this.entries()) {
      yield key;
    }
  }

  *values(): IterableIterator<V> {
    for (const [, value] of this.entries()) {
      yield value;
    }
  }

  forEach(
    callbackfn: (value: V, key: K, map: ReadonlyMap<K, V>) => void,
    thisArg?: unknown
  ): void {
    this.#assertReadable();

    for (const [key, value] of this.entries()) {
      callbackfn.call(thisArg, value, key, this);
    }
  }

  [Symbol.iterator](): IterableIterator<[K, V]> {
    return this.entries();
  }

  get [Symbol.toStringTag](): string {
    return "StagedReadonlyMap";
  }
}

function assertResourceRead(
  reads: ReadonlySet<StateResource>,
  resource: StateResource,
  systemId: string
): void {
  if (!reads.has(resource)) {
    throw new Error(
      `System ${systemId} attempted undeclared read of resource "${resource}".`
    );
  }
}

function assertResourceWrite(
  writes: ReadonlySet<StateResource>,
  resource: StateResource,
  systemId: string
): void {
  if (!writes.has(resource)) {
    throw new Error(
      `System ${systemId} attempted undeclared write of resource "${resource}".`
    );
  }
}

function createStateView<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
>(
  base: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >,
  eventLedger: EventLedger,
  patches: StatePatches<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >,
  reads: ReadonlySet<StateResource>,
  systemId: string
): WorldState<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  const read = (resource: StateResource): void =>
    assertResourceRead(reads, resource, systemId);

  const view = {
    get campaign() {
      read("campaign");
      return base.campaign;
    },
    get countries() {
      read("countries");
      return new StagedReadonlyMap(
        base.countries,
        patches.countries,
        () => read("countries")
      );
    },
    get provinces() {
      read("provinces");
      return new StagedReadonlyMap(
        base.provinces,
        patches.provinces,
        () => read("provinces")
      );
    },
    get units() {
      read("units");
      return new StagedReadonlyMap(
        base.units,
        patches.units,
        () => read("units")
      );
    },
    get wars() {
      read("wars");
      return new StagedReadonlyMap(
        base.wars,
        patches.wars,
        () => read("wars")
      );
    },
    get treaties() {
      read("treaties");
      return new StagedReadonlyMap(
        base.treaties,
        patches.treaties,
        () => read("treaties")
      );
    },
    get rngStreams() {
      read("rngStreams");
      return new StagedReadonlyMap(
        base.rngStreams,
        patches.rngStreams,
        () => read("rngStreams")
      );
    },
    get eventCursor() {
      read("events");
      return eventLedger.nextSequence - 1;
    }
  };

  return Object.freeze(view) as WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >;
}

function commitMap<K extends string, V>(
  base: ReadonlyMap<K, V>,
  patches: ReadonlyMap<K, V>
): ReadonlyMap<K, V> {
  if (patches.size === 0) {
    return base;
  }

  const root =
    base instanceof SnapshotReadonlyMap ? base.root : base;
  const combinedDelta = new Map(
    base instanceof SnapshotReadonlyMap ? base.delta : []
  );

  for (const [key, value] of patches) {
    combinedDelta.set(key, value);
  }

  return new SnapshotReadonlyMap(root, combinedDelta);
}

export class SimulationSystemError extends Error {
  readonly systemId: string;

  constructor(systemId: string, cause: unknown) {
    const message =
      cause instanceof Error ? cause.message : "Unknown system error.";
    super(`Simulation system "${systemId}" failed: ${message}`, { cause });
    this.name = "SimulationSystemError";
    this.systemId = systemId;
  }
}

export interface AdvanceOneDayOptions {
  readonly majorEventTypes?: readonly string[];
}

export interface TickResult<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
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

/**
 * Executes one deterministic daily tick using resource overlays and a commit
 * barrier. No input object or input Map is mutated. Only maps with staged
 * changes receive a new persistent delta snapshot.
 */
export function advanceOneDay<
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
  initialEventLedger: EventLedger,
  systems: readonly SimulationSystem<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >[],
  options: AdvanceOneDayOptions = {}
): TickResult<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  assertWorldStateInvariants(state, initialEventLedger);

  if (
    state.campaign.day === Number.MAX_SAFE_INTEGER ||
    state.campaign.revision === Number.MAX_SAFE_INTEGER
  ) {
    throw new RangeError("Campaign day or revision cannot be incremented safely.");
  }

  const targetDay = state.campaign.day + 1;
  const orderedSystems = sortSimulationSystems(systems);
  const majorEventTypes = options.majorEventTypes ?? [];

  const patches: StatePatches<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  > = {
    countries: new Map(),
    provinces: new Map(),
    units: new Map(),
    wars: new Map(),
    treaties: new Map(),
    rngStreams: new Map()
  };

  let eventLedger = initialEventLedger;
  const executedSystemIds: string[] = [];

  for (const system of orderedSystems) {
    if (!isSystemDue(system, targetDay, majorEventTypes)) {
      continue;
    }

    const reads = new Set(system.reads);
    const writes = new Set(system.writes);
    const streamKey = system.rngStreamKey ?? system.id;

    let randomState =
      patches.rngStreams.get(streamKey) ??
      state.rngStreams.get(streamKey) ??
      forkRng(createRng(state.campaign.seed), streamKey);
    let randomWasUsed = false;

    const random: SimulationRandom = Object.freeze({
      nextUint64(): bigint {
        const [value, nextState] = nextUint64(randomState);
        randomState = nextState;
        randomWasUsed = true;
        return value;
      },
      snapshot(): RngState {
        return randomState;
      }
    });

    const requireWrite = (resource: StateResource): void =>
      assertResourceWrite(writes, resource, system.id);

    const writer: SimulationStateWriter<
      TCountryState,
      TProvinceState,
      TUnitState,
      TWarState,
      TTreatyState
    > = Object.freeze({
      setCountryState(id: string, value: TCountryState): void {
        requireWrite("countries");
        patches.countries.set(id as CountryId, value);
      },
      setProvinceState(id: string, value: TProvinceState): void {
        requireWrite("provinces");
        patches.provinces.set(id as ProvinceId, value);
      },
      setUnitState(id: string, value: TUnitState): void {
        requireWrite("units");
        patches.units.set(id as UnitId, value);
      },
      setWarState(id: string, value: TWarState): void {
        requireWrite("wars");
        patches.wars.set(id as WarId, value);
      },
      setTreatyState(id: string, value: TTreatyState): void {
        requireWrite("treaties");
        patches.treaties.set(id as TreatyId, value);
      },
      emitEvent(event: GameEvent): void {
        requireWrite("events");

        if (
          event.campaignId !== state.campaign.campaignId ||
          event.tick !== targetDay ||
          event.sourceSystem !== system.id ||
          event.rulesetVersion !== state.campaign.rulesetVersion
        ) {
          throw new Error(
            "System event must match the current campaign, tick, source system and ruleset version."
          );
        }

        eventLedger = appendEvent(eventLedger, event);
      }
    });

    const context: SimulationSystemContext<
      TCountryState,
      TProvinceState,
      TUnitState,
      TWarState,
      TTreatyState
    > = Object.freeze({
      tick: targetDay,
      phase: system.phase,
      random,
      writer
    });

    const systemState = createStateView(
      state,
      eventLedger,
      patches,
      reads,
      system.id
    );

    try {
      const outcome: unknown = system.run(systemState, context);

      if (
        outcome !== undefined &&
        typeof outcome === "object" &&
        outcome !== null &&
        "then" in outcome &&
        typeof (outcome as { then?: unknown }).then === "function"
      ) {
        throw new TypeError("Simulation systems must be synchronous.");
      }
    } catch (error) {
      throw new SimulationSystemError(system.id, error);
    }

    if (randomWasUsed) {
      patches.rngStreams.set(streamKey, random.snapshot());
    }

    executedSystemIds.push(system.id);
  }

  const nextState: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  > = Object.freeze({
    campaign: Object.freeze({
      ...state.campaign,
      day: targetDay,
      revision: state.campaign.revision + 1
    }),
    countries: commitMap(state.countries, patches.countries),
    provinces: commitMap(state.provinces, patches.provinces),
    units: commitMap(state.units, patches.units),
    wars: commitMap(state.wars, patches.wars),
    treaties: commitMap(state.treaties, patches.treaties),
    rngStreams: commitMap(state.rngStreams, patches.rngStreams),
    eventCursor: eventLedger.nextSequence - 1
  });

  assertWorldStateInvariants(nextState, eventLedger);

  return Object.freeze({
    state: nextState,
    eventLedger,
    executedSystemIds: Object.freeze(executedSystemIds)
  });
}
