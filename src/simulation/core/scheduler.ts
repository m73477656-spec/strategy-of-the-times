import type { GameEvent } from "./events";
import type { WorldState } from "../domain/world-state";
import type { CountryId, ProvinceId, TreatyId, UnitId, WarId } from "../domain/ids";

export const SIMULATION_PHASES = [
  "diplomacy-triggers",
  "weekly-operational-planning",
  "critical-logistics",
  "unit-movement",
  "active-front-combat",
  "active-occupation-security",
  "stockout-price-response",
  "event-expiry",
  "weekly-market-labor-reconciliation",
  "monthly-fiscal-close",
  "quarterly-world-recalibration",
  "strategic-ai-planning"
] as const;

export type SimulationPhase = (typeof SIMULATION_PHASES)[number];
export type SimulationCadence =
  | "daily"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "on-major-event";

export type SimulationResource =
  | "countries"
  | "provinces"
  | "units"
  | "wars"
  | "treaties"
  | "events";

export interface SimulationWriter<TCountryState = unknown> {
  setCountryState(id: CountryId, value: TCountryState): void;
  setProvinceState(id: ProvinceId, value: unknown): void;
  setUnitState(id: UnitId, value: unknown): void;
  setWarState(id: WarId, value: unknown): void;
  setTreatyState(id: TreatyId, value: unknown): void;
  emitEvent(event: GameEvent): void;
}

export interface SimulationRandom {
  nextUint64(): bigint;
}

export interface SimulationSystemContext<TCountryState = unknown> {
  /** The day being computed, counted from 2025-01-01 as day zero. */
  readonly tick: number;
  readonly writer: SimulationWriter<TCountryState>;
  readonly random: SimulationRandom;
}

export interface SimulationSystem<TCountryState = unknown> {
  readonly id: string;
  readonly version: string;
  readonly phase: SimulationPhase;
  readonly cadence: SimulationCadence;
  readonly priority: number;
  readonly reads: readonly SimulationResource[];
  readonly writes: readonly SimulationResource[];
  readonly after: readonly string[];
  readonly rngStreamKey?: string;
  readonly majorEventTypes?: readonly GameEvent["eventType"][];
  run(
    state: WorldState<TCountryState>,
    context: SimulationSystemContext<TCountryState>
  ): void;
}

export class SimulationScheduleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SimulationScheduleError";
  }
}

const phaseIndex = new Map(
  SIMULATION_PHASES.map((phase, index) => [phase, index] as const)
);

function compareSystems<TCountryState>(
  left: SimulationSystem<TCountryState>,
  right: SimulationSystem<TCountryState>
): number {
  const phaseDifference =
    (phaseIndex.get(left.phase) ?? Number.MAX_SAFE_INTEGER) -
    (phaseIndex.get(right.phase) ?? Number.MAX_SAFE_INTEGER);

  if (phaseDifference !== 0) return phaseDifference;
  if (left.priority !== right.priority) return left.priority - right.priority;
  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

/**
 * Orders systems by the declared phase, then explicit priority and stable ID.
 * Same-phase dependencies expressed with `after` are topologically enforced.
 */
export function orderSimulationSystems<TCountryState>(
  systems: readonly SimulationSystem<TCountryState>[]
): readonly SimulationSystem<TCountryState>[] {
  const byId = new Map<string, SimulationSystem<TCountryState>>();

  for (const system of systems) {
    if (!system.id || !system.version) {
      throw new SimulationScheduleError("Every simulation system needs a non-empty ID and version.");
    }
    if (!phaseIndex.has(system.phase)) {
      throw new SimulationScheduleError(`Unknown simulation phase: ${String(system.phase)}.`);
    }
    if (!Number.isSafeInteger(system.priority)) {
      throw new SimulationScheduleError(`System ${system.id} has an invalid priority.`);
    }
    if (byId.has(system.id)) {
      throw new SimulationScheduleError(`Duplicate simulation system ID: ${system.id}.`);
    }
    byId.set(system.id, system);
  }

  const dependencies = new Map<string, Set<string>>();
  for (const system of systems) {
    const currentDependencies = new Set<string>();
    for (const dependencyId of system.after) {
      const dependency = byId.get(dependencyId);
      if (!dependency) {
        throw new SimulationScheduleError(
          `System ${system.id} depends on missing system ${dependencyId}.`
        );
      }
      if (
        (phaseIndex.get(dependency.phase) ?? -1) >
        (phaseIndex.get(system.phase) ?? -1)
      ) {
        throw new SimulationScheduleError(
          `System ${system.id} cannot run after later-phase system ${dependencyId}.`
        );
      }
      currentDependencies.add(dependencyId);
    }
    dependencies.set(system.id, currentDependencies);
  }

  const stableSystems = [...systems].sort(compareSystems);
  const ordered: SimulationSystem<TCountryState>[] = [];
  const completed = new Set<string>();

  while (ordered.length < systems.length) {
    const next = stableSystems.find((system) => {
      if (completed.has(system.id)) return false;
      const required = dependencies.get(system.id) ?? new Set<string>();
      return [...required].every((dependencyId) => completed.has(dependencyId));
    });

    if (!next) {
      throw new SimulationScheduleError("Simulation system dependency cycle detected.");
    }

    ordered.push(next);
    completed.add(next.id);
  }

  return Object.freeze(ordered);
}

function getCampaignDate(day: number): Date {
  const epoch = Date.UTC(2025, 0, 1);
  const date = new Date(epoch);
  date.setUTCDate(date.getUTCDate() + day);

  if (Number.isNaN(date.getTime())) {
    throw new RangeError("Campaign day is outside the supported UTC calendar range.");
  }

  return date;
}

function isLastDayOfMonth(date: Date): boolean {
  const nextDay = new Date(date.getTime());
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return nextDay.getUTCMonth() !== date.getUTCMonth();
}

export function systemRunsOnDay(
  system: SimulationSystem,
  nextTick: number,
  recentEvents: readonly GameEvent[] = []
): boolean {
  switch (system.cadence) {
    case "daily":
      return true;
    case "weekly":
      // Weekly systems reconcile every seven campaign days from the baseline.
      return nextTick > 0 && nextTick % 7 === 0;
    case "monthly": {
      const date = getCampaignDate(nextTick);
      return isLastDayOfMonth(date);
    }
    case "quarterly": {
      const date = getCampaignDate(nextTick);
      return (
        isLastDayOfMonth(date) &&
        (date.getUTCMonth() + 1) % 3 === 0
      );
    }
    case "on-major-event": {
      const triggerTypes = new Set(system.majorEventTypes ?? []);
      return recentEvents.some(
        (event) => triggerTypes.has(event.eventType) && event.tick >= nextTick - 1
      );
    }
    default:
      return false;
  }
}
