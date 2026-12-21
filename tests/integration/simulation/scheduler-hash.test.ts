import { describe, expect, it } from "vitest";

import { hashWorldState } from "../../../src/simulation/core/hash";
import { advanceOneDay } from "../../../src/simulation/core/tick";
import { createEventLedger } from "../../../src/simulation/core/events";
import {
  getGregorianDate,
  isSystemDue,
  sortSimulationSystems,
  type SimulationSystem
} from "../../../src/simulation/core/scheduler";
import {
  toCampaignId,
  toCountryId
} from "../../../src/simulation/domain/ids";
import type { WorldState } from "../../../src/simulation/domain/world-state";

interface CountryState {
  readonly taxRateBasisPoints: number;
  readonly metadata?: {
    readonly tags: readonly string[];
  };
}

const campaignId = toCampaignId("scheduler-contracts");
const countryId = toCountryId("DEU");

function createWorld(): WorldState<CountryState> {
  return {
    campaign: {
      campaignId,
      day: 0,
      revision: 0,
      rulesetVersion: "test-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      seed: 2025n
    },
    countries: new Map([
      [countryId, {
        taxRateBasisPoints: 3_500,
        metadata: { tags: ["verified"] }
      }]
    ]),
    provinces: new Map(),
    units: new Map(),
    wars: new Map(),
    treaties: new Map(),
    rngStreams: new Map(),
    eventCursor: 0
  };
}

function system(
  overrides: Partial<SimulationSystem<CountryState>> &
    Pick<SimulationSystem<CountryState>, "id" | "phase" | "run">
): SimulationSystem<CountryState> {
  return {
    id: overrides.id,
    version: overrides.version ?? "v1",
    phase: overrides.phase,
    cadence: overrides.cadence ?? "daily",
    priority: overrides.priority ?? 0,
    reads: overrides.reads ?? [],
    writes: overrides.writes ?? [],
    after: overrides.after ?? [],
    rngStreamKey: overrides.rngStreamKey,
    majorEventTypes: overrides.majorEventTypes,
    run: overrides.run
  };
}

describe("simulation scheduler contracts", () => {
  it("honours explicit dependencies before priority within a phase", () => {
    const systems = [
      system({
        id: "commands.second",
        phase: "commands",
        priority: -100,
        after: ["commands.first"],
        run: () => undefined
      }),
      system({
        id: "commands.first",
        phase: "commands",
        priority: 100,
        run: () => undefined
      }),
      system({
        id: "diplomacy.first",
        phase: "diplomacy-triggers",
        after: ["commands.second"],
        run: () => undefined
      })
    ];

    expect(sortSimulationSystems(systems).map((entry) => entry.id)).toEqual([
      "commands.first",
      "commands.second",
      "diplomacy.first"
    ]);
  });

  it("rejects missing dependencies, cycles and dependencies on later phases", () => {
    const cyclic = [
      system({
        id: "commands.a",
        phase: "commands",
        after: ["commands.b"],
        run: () => undefined
      }),
      system({
        id: "commands.b",
        phase: "commands",
        after: ["commands.a"],
        run: () => undefined
      })
    ];

    expect(() => sortSimulationSystems(cyclic)).toThrow(/cycle/i);

    const missing = system({
      id: "commands.orphan",
      phase: "commands",
      after: ["missing.system"],
      run: () => undefined
    });
    expect(() => sortSimulationSystems([missing])).toThrow(/unknown system/i);

    const laterDependency = [
      system({
        id: "combat.first",
        phase: "active-front-combat",
        run: () => undefined
      }),
      system({
        id: "commands.first",
        phase: "commands",
        after: ["combat.first"],
        run: () => undefined
      })
    ];
    expect(() => sortSimulationSystems(laterDependency)).toThrow(/later-phase/i);
  });

  it("uses Gregorian calendar boundaries including leap years", () => {
    expect(getGregorianDate(0)).toEqual({ year: 2025, month: 1, day: 1 });
    expect(getGregorianDate(30)).toEqual({ year: 2025, month: 1, day: 31 });
    expect(getGregorianDate(1153)).toEqual({ year: 2028, month: 2, day: 28 });
    expect(getGregorianDate(1154)).toEqual({ year: 2028, month: 2, day: 29 });
    expect(() => getGregorianDate(-1)).toThrow(RangeError);

    expect(isSystemDue({ cadence: "quarterly" }, 89)).toBe(true);
    expect(isSystemDue({ cadence: "quarterly" }, 119)).toBe(false);
  });

  it("triggers event-driven systems only for a matching major event", () => {
    const systemDefinition = {
      cadence: "every-30-days-or-major-event" as const,
      majorEventTypes: ["WAR_DECLARED"]
    };

    expect(isSystemDue(systemDefinition, 29, ["TREATY_SIGNED"])).toBe(false);
    expect(isSystemDue(systemDefinition, 29, ["WAR_DECLARED"])).toBe(true);
    expect(isSystemDue(systemDefinition, 30, [])).toBe(true);
  });
});

describe("canonical world state hashing", () => {
  it("ignores object property and Map insertion order", () => {
    const first = {
      metadata: { release: "v1", epoch: 2025n },
      countries: new Map([
        ["DEU", { b: 2, a: 1 }],
        ["FRA", { b: 4, a: 3 }]
      ])
    };

    const second = {
      countries: new Map([
        ["FRA", { a: 3, b: 4 }],
        ["DEU", { a: 1, b: 2 }]
      ]),
      metadata: { epoch: 2025n, release: "v1" }
    };

    expect(hashWorldState(first)).toBe(hashWorldState(second));
  });

  it("rejects cycles and non-finite numbers", () => {
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;

    expect(() => hashWorldState(cyclic)).toThrow(/cyclic/i);
    expect(() => hashWorldState({ population: Number.NaN })).toThrow(/non-finite/i);
    expect(() => hashWorldState({ population: Number.POSITIVE_INFINITY })).toThrow(/non-finite/i);
  });
});

describe("system read isolation", () => {
  it("prevents a system from mutating entity records or nested arrays through reads", () => {
    const initial = createWorld();

    const systemDefinition = system({
      id: "economy.mutator",
      phase: "stockout-price-response",
      reads: ["countries"],
      run: (state) => {
        const country = state.countries.get(countryId);

        if (!country) {
          throw new Error("Missing test country.");
        }

        (country as { taxRateBasisPoints: number }).taxRateBasisPoints = 9_999;
      }
    });

    expect(() =>
      advanceOneDay(initial, createEventLedger(campaignId), [systemDefinition])
    ).toThrow(/read-only/i);

    expect(initial.countries.get(countryId)?.taxRateBasisPoints).toBe(3_500);
  });

  it("prevents nested array writes returned by a read-only Map", () => {
    const initial = createWorld();

    const systemDefinition = system({
      id: "economy.nested-mutator",
      phase: "stockout-price-response",
      reads: ["countries"],
      run: (state) => {
        const country = state.countries.get(countryId);

        if (!country?.metadata) {
          throw new Error("Missing nested country metadata.");
        }

        (country.metadata.tags as string[]).push("unverified");
      }
    });

    expect(() =>
      advanceOneDay(initial, createEventLedger(campaignId), [systemDefinition])
    ).toThrow(/read-only/i);

    expect(initial.countries.get(countryId)?.metadata?.tags).toEqual(["verified"]);
  });
});
