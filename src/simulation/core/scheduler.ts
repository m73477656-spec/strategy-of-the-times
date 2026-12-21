import type { WorldState } from "../domain/world-state";
import type { CountryId, ProvinceId, TreatyId, UnitId, WarId } from "../domain/ids";

export const SIMULATION_PHASES = [
  "commands",
  "diplomacy-triggers",
  "unit-movement",
  "active-front-combat",
  "active-occupation-security",
  "critical-logistics",
  "stockout-price-response",
  "event-expiry",
  "weekly-logistics",
  "operational-ai-planning",
  "selected-market-labor",
  "monthly-fiscal-close",
  "sector-accounts",
  "wages-price-index",
  "recruitment-law-review",
  "demographic-settlement",
  "quarterly-slow-recalibration",
  "infrastructure-productivity-recalibration",
  "strategic-ai-planning"
] as const;

export type SimulationPhase = (typeof SIMULATION_PHASES)[number];

export const SIMULATION_CADENCES = [
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "every-30-days-or-major-event"
] as const;

export type SimulationCadence = (typeof SIMULATION_CADENCES)[number];

export const STATE_RESOURCES = [
  "campaign",
  "countries",
  "provinces",
  "units",
  "wars",
  "treaties",
  "rngStreams",
  "events"
] as const;

export type StateResource = (typeof STATE_RESOURCES)[number];

export interface SimulationRandom {
  nextUint64(): bigint;
  snapshot(): RngStreamSnapshot;
}

export interface RngStreamSnapshot {
  readonly algorithm: "xoshiro256**";
  readonly seedExpansion: "splitmix64-v1";
  readonly forkAlgorithm: "fnv1a64-stream-v1";
  readonly words: readonly [bigint, bigint, bigint, bigint];
}

export interface SimulationStateWriter<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  setCountryState(id: CountryId, value: TCountryState): void;
  setProvinceState(id: ProvinceId, value: TProvinceState): void;
  setUnitState(id: UnitId, value: TUnitState): void;
  setWarState(id: WarId, value: TWarState): void;
  setTreatyState(id: TreatyId, value: TTreatyState): void;
  emitEvent(event: import("./events").GameEvent): void;
}

export interface SimulationSystemContext<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  readonly tick: number;
  readonly phase: SimulationPhase;
  readonly random: SimulationRandom;
  readonly writer: SimulationStateWriter<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >;
}

export interface SimulationSystem<
  TCountryState = unknown,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
> {
  readonly id: string;
  readonly version: string;
  readonly phase: SimulationPhase;
  readonly cadence: SimulationCadence;
  /** Lower values run first within a phase. */
  readonly priority: number;
  readonly reads: readonly StateResource[];
  readonly writes: readonly StateResource[];
  /** Explicit execution dependencies, in addition to phase/priority ordering. */
  readonly after: readonly string[];
  /** Defaults to the system ID. Shared keys deliberately share one RNG stream. */
  readonly rngStreamKey?: string;
  /** If omitted, any major event triggers an every-30-days-or-major-event system. */
  readonly majorEventTypes?: readonly string[];
  run(
    state: WorldState<
      TCountryState,
      TProvinceState,
      TUnitState,
      TWarState,
      TTreatyState
    >,
    context: SimulationSystemContext<
      TCountryState,
      TProvinceState,
      TUnitState,
      TWarState,
      TTreatyState
    >
  ): void;
}

export class SystemContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SystemContractError";
  }
}

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isUniqueKnownList<T extends string>(
  values: readonly T[],
  allowed: readonly T[]
): boolean {
  const seen = new Set<string>();

  for (const value of values) {
    if (!allowed.includes(value) || seen.has(value)) {
      return false;
    }

    seen.add(value);
  }

  return true;
}

/**
 * Produces a deterministic phase/priority/ID ordering and verifies explicit
 * dependencies. Dependencies within a phase are topologically ordered; phase
 * ordering is authoritative and cannot be overridden by a dependency edge.
 */
export function sortSimulationSystems<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
>(
  systems: readonly SimulationSystem<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >[]
): readonly SimulationSystem<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
>[] {
  const byId = new Map<string, SimulationSystem<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >>();
  const phaseIndex = new Map<string, number>();

  for (const system of systems) {
    if (
      typeof system.id !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(system.id)
    ) {
      throw new SystemContractError("System ID must be a stable 1–128 character ASCII identifier.");
    }

    if (byId.has(system.id)) {
      throw new SystemContractError(`Duplicate simulation system ID: ${system.id}.`);
    }

    const currentPhaseIndex = SIMULATION_PHASES.indexOf(system.phase);
    if (currentPhaseIndex < 0) {
      throw new SystemContractError(`Unknown phase for system ${system.id}.`);
    }

    if (!SIMULATION_CADENCES.includes(system.cadence)) {
      throw new SystemContractError(`Unknown cadence for system ${system.id}.`);
    }

    if (
      !Number.isSafeInteger(system.priority) ||
      typeof system.version !== "string" ||
      system.version.length === 0
    ) {
      throw new SystemContractError(`System ${system.id} has invalid version or priority metadata.`);
    }

    if (
      !isUniqueKnownList(system.reads, STATE_RESOURCES) ||
      !isUniqueKnownList(system.writes, STATE_RESOURCES)
    ) {
      throw new SystemContractError(`System ${system.id} has duplicate or unknown resource declarations.`);
    }

    if (
      new Set(system.after).size !== system.after.length ||
      system.after.some((dependency) => typeof dependency !== "string" || dependency.length === 0)
    ) {
      throw new SystemContractError(`System ${system.id} has invalid dependency declarations.`);
    }

    if (
      system.rngStreamKey !== undefined &&
      (system.rngStreamKey.length === 0 || system.rngStreamKey.length > 256)
    ) {
      throw new SystemContractError(`System ${system.id} has an invalid RNG stream key.`);
    }

    if (
      system.majorEventTypes !== undefined &&
      system.majorEventTypes.some((eventType) => eventType.length === 0)
    ) {
      throw new SystemContractError(`System ${system.id} has an invalid major event type.`);
    }

    byId.set(system.id, system);
    phaseIndex.set(system.id, currentPhaseIndex);
  }

  for (const system of systems) {
    for (const dependencyId of system.after) {
      const dependency = byId.get(dependencyId);

      if (!dependency) {
        throw new SystemContractError(
          `System ${system.id} depends on unknown system ${dependencyId}.`
        );
      }

      if ((phaseIndex.get(dependencyId) ?? -1) > (phaseIndex.get(system.id) ?? -1)) {
        throw new SystemContractError(
          `System ${system.id} cannot depend on later-phase system ${dependencyId}.`
        );
      }
    }
  }

  const result: SimulationSystem<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >[] = [];

  for (const phase of SIMULATION_PHASES) {
    const remaining = new Map(
      systems
        .filter((system) => system.phase === phase)
        .map((system) => [system.id, system] as const)
    );

    while (remaining.size > 0) {
      const ready = [...remaining.values()]
        .filter((system) =>
          system.after.every((dependencyId) => {
            const dependencyPhase = phaseIndex.get(dependencyId);
            if (dependencyPhase === undefined) {
              return false;
            }

            return (
              dependencyPhase < SIMULATION_PHASES.indexOf(phase) ||
              result.some((completed) => completed.id === dependencyId)
            );
          })
        )
        .sort((left, right) => {
          if (left.priority !== right.priority) {
            return left.priority - right.priority;
          }

          return compareAscii(left.id, right.id);
        });

      const next = ready[0];

      if (!next) {
        throw new SystemContractError(
          `System dependency cycle detected in phase ${phase}.`
        );
      }

      result.push(next);
      remaining.delete(next.id);
    }
  }

  return Object.freeze(result);
}

/** Gregorian calendar date at an epoch-day offset from 2025-01-01 UTC. */
export function getGregorianDate(epochDay: number): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  if (!Number.isSafeInteger(epochDay) || epochDay < 0) {
    throw new RangeError("Campaign day must be a non-negative safe integer.");
  }

  // Howard Hinnant civil_from_days, using integer arithmetic only.
  const daysSinceUnixEpoch = BigInt(epochDay) + 20_089n;
  const shiftedDays = daysSinceUnixEpoch + 719_468n;
  const era = shiftedDays / 146_097n;
  const dayOfEra = shiftedDays - era * 146_097n;
  const yearOfEra =
    (dayOfEra -
      dayOfEra / 1_460n +
      dayOfEra / 36_524n -
      dayOfEra / 146_096n) /
    365n;
  let year = yearOfEra + era * 400n;
  const dayOfYear =
    dayOfEra -
    (365n * yearOfEra + yearOfEra / 4n - yearOfEra / 100n);
  const monthPrime = (5n * dayOfYear + 2n) / 153n;
  const day =
    dayOfYear - (153n * monthPrime + 2n) / 5n + 1n;
  const month =
    monthPrime + (monthPrime < 10n ? 3n : -9n);

  if (month <= 2n) {
    year += 1n;
  }

  return {
    year: Number(year),
    month: Number(month),
    day: Number(day)
  };
}

function isLastDayOfMonth(date: {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}): boolean {
  const isLeapYear =
    date.year % 4 === 0 &&
    (date.year % 100 !== 0 || date.year % 400 === 0);
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ][date.month - 1];

  return date.day === daysInMonth;
}

export function isSystemDue(
  system: Pick<SimulationSystem, "cadence" | "majorEventTypes">,
  targetDay: number,
  majorEventTypes: readonly string[] = []
): boolean {
  switch (system.cadence) {
    case "daily":
      return true;
    case "weekly":
      return targetDay % 7 === 0;
    case "monthly":
      return isLastDayOfMonth(getGregorianDate(targetDay));
    case "quarterly": {
      const date = getGregorianDate(targetDay);
      return isLastDayOfMonth(date) && date.month % 3 === 0;
    }
    case "every-30-days-or-major-event": {
      if (targetDay % 30 === 0) {
        return true;
      }

      if (majorEventTypes.length === 0) {
        return false;
      }

      if (system.majorEventTypes === undefined) {
        return true;
      }

      return system.majorEventTypes.some((eventType) =>
        majorEventTypes.includes(eventType)
      );
    }
    default: {
      const exhaustive: never = system.cadence;
      return exhaustive;
    }
  }
}
