import { describe, expect, it } from "vitest";

import { hashWorldState } from "../../../src/simulation/core/hash";
import { advanceOneDay } from "../../../src/simulation/core/tick";
import type { SimulationSystem } from "../../../src/simulation/core/scheduler";
import {
  toActorId,
  toCampaignId,
  toCommandId,
  toCountryId,
  toEventId
} from "../../../src/simulation/domain/ids";
import type { WorldState } from "../../../src/simulation/domain/world-state";
import { createEventLedger } from "../../../src/simulation/core/events";

interface TestCountryState {
  readonly taxRateBasisPoints: number;
  readonly dailyCounter?: number;
  readonly diplomacyReady?: boolean;
  readonly logisticsReady?: boolean;
  readonly combatPrepared?: boolean;
  readonly randomSample?: bigint;
}

const campaignId = toCampaignId("campaign-engine-test");
const countryId = toCountryId("DEU");
const actorId = toActorId("actor-DEU");

function createWorld(day = 0, seed = 2025n): WorldState<TestCountryState> {
  return {
    campaign: {
      campaignId,
      day,
      revision: 0,
      rulesetVersion: "ruleset-test-v1",
      worldBaselineVersion: "baseline-test-v1",
      contentVersion: "content-test-v1",
      seed
    },
    countries: new Map([[countryId, { taxRateBasisPoints: 3_500 }]]),
    provinces: new Map(),
    units: new Map(),
    wars: new Map(),
    treaties: new Map(),
    rngStreams: new Map(),
    eventCursor: 0
  };
}

function createSystem(
  overrides: Partial<SimulationSystem<TestCountryState>> &
    Pick<SimulationSystem<TestCountryState>, "id" | "phase" | "run">
): SimulationSystem<TestCountryState> {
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

describe("deterministic daily simulation tick", () => {
  it("produces the same state hash from the same seed and system set", () => {
    const system = createSystem({
      id: "economy.daily",
      phase: "stockout-price-response",
      reads: ["countries", "rngStreams"],
      writes: ["countries", "rngStreams"],
      run: (state, context) => {
        const country = state.countries.get(countryId);

        if (!country) {
          throw new Error("Missing test country.");
        }

        const randomSample = context.random.nextUint64();
        context.writer.setCountryState(countryId, {
          ...country,
          dailyCounter: (country.dailyCounter ?? 0) + 1,
          randomSample
        });
      }
    });

    const first = advanceOneDay(
      createWorld(),
      createEventLedger(campaignId),
      [system]
    );
    const second = advanceOneDay(
      createWorld(),
      createEventLedger(campaignId),
      [system]
    );

    expect(first.state.campaign.day).toBe(1);
    expect(first.state.campaign.revision).toBe(1);
    expect(first.executedSystemIds).toEqual(["economy.daily"]);
    expect(hashWorldState(first.state)).toBe(hashWorldState(second.state));
  });

  it("rolls back country writes, emitted events and RNG when a later system fails", () => {
    const initialState = createWorld();
    const initialEventLedger = createEventLedger(campaignId);

    const producer = createSystem({
      id: "diplomacy.producer",
      phase: "diplomacy-triggers",
      reads: ["countries", "rngStreams"],
      writes: ["countries", "rngStreams", "events"],
      run: (state, context) => {
        const country = state.countries.get(countryId);

        if (!country) {
          throw new Error("Missing test country.");
        }

        context.random.nextUint64();
        context.writer.setCountryState(countryId, {
          ...country,
          dailyCounter: 1
        });
        context.writer.emitEvent({
          eventId: toEventId("evt-1"),
          eventType: "COUNTRY_TAX_RATE_CHANGED",
          campaignId,
          tick: 1,
          sequence: 1,
          sourceSystem: "diplomacy.producer",
          rulesetVersion: "ruleset-test-v1",
          actorId,
          targetIds: [countryId],
          commandId: toCommandId("cmd-tick-test-1"),
          causeEventIds: [],
          payload: {
            before: { value: 3_500, unit: "basis_points" },
            after: { value: 4_000, unit: "basis_points" }
          },
          visibility: "actor",
          visibleToActorIds: [actorId],
          severity: "info",
          effectiveDay: 1
        });
      }
    });

    const failingSystem = createSystem({
      id: "combat.failing",
      phase: "active-front-combat",
      run: () => {
        throw new Error("Injected phase failure.");
      }
    });

    expect(() =>
      advanceOneDay(initialState, initialEventLedger, [
        producer,
        failingSystem
      ])
    ).toThrow(/combat\.failing/);

    expect(initialState.campaign.day).toBe(0);
    expect(initialState.campaign.revision).toBe(0);
    expect(initialState.eventCursor).toBe(0);
    expect(initialState.rngStreams.size).toBe(0);
    expect(initialState.countries.get(countryId)?.dailyCounter).toBeUndefined();
    expect(initialEventLedger.events).toHaveLength(0);
    expect(initialEventLedger.nextSequence).toBe(1);
  });

  it("runs systems in declared phase and priority order, independent of input order", () => {
    const executionOrder: string[] = [];
    const systems = [
      createSystem({
        id: "combat.zulu",
        phase: "active-front-combat",
        run: () => executionOrder.push("combat.zulu")
      }),
      createSystem({
        id: "diplomacy.beta",
        phase: "diplomacy-triggers",
        priority: 20,
        run: () => executionOrder.push("diplomacy.beta")
      }),
      createSystem({
        id: "diplomacy.alpha",
        phase: "diplomacy-triggers",
        priority: 10,
        run: () => executionOrder.push("diplomacy.alpha")
      })
    ];

    const result = advanceOneDay(
      createWorld(),
      createEventLedger(campaignId),
      systems
    );

    expect(executionOrder).toEqual([
      "diplomacy.alpha",
      "diplomacy.beta",
      "combat.zulu"
    ]);
    expect(result.executedSystemIds).toEqual(executionOrder);
  });

  it("exposes earlier phase writes but never exposes later phase output early", () => {
    const systems = [
      createSystem({
        id: "combat.preparation",
        phase: "active-front-combat",
        reads: ["countries"],
        writes: ["countries"],
        run: (state, context) => {
          const country = state.countries.get(countryId);

          if (!country) {
            throw new Error("Missing test country.");
          }

          expect(country.diplomacyReady).toBe(true);
          expect(country.logisticsReady).toBeUndefined();
          context.writer.setCountryState(countryId, {
            ...country,
            combatPrepared: true
          });
        }
      }),
      createSystem({
        id: "logistics",
        phase: "critical-logistics",
        reads: ["countries"],
        writes: ["countries"],
        run: (state, context) => {
          const country = state.countries.get(countryId);

          if (!country) {
            throw new Error("Missing test country.");
          }

          expect(country.combatPrepared).toBe(true);
          context.writer.setCountryState(countryId, {
            ...country,
            logisticsReady: true
          });
        }
      }),
      createSystem({
        id: "diplomacy",
        phase: "diplomacy-triggers",
        reads: ["countries"],
        writes: ["countries"],
        run: (state, context) => {
          const country = state.countries.get(countryId);

          if (!country) {
            throw new Error("Missing test country.");
          }

          expect(country.combatPrepared).toBeUndefined();
          expect(country.logisticsReady).toBeUndefined();
          context.writer.setCountryState(countryId, {
            ...country,
            diplomacyReady: true
          });
        }
      })
    ];

    const result = advanceOneDay(
      createWorld(),
      createEventLedger(campaignId),
      systems
    );

    expect(result.state.countries.get(countryId)).toMatchObject({
      diplomacyReady: true,
      logisticsReady: true,
      combatPrepared: true
    });
  });

  it("rejects undeclared resource reads and writes", () => {
    const undeclaredRead = createSystem({
      id: "economy.undeclared-read",
      phase: "stockout-price-response",
      run: (state) => {
        void state.countries.size;
      }
    });

    expect(() =>
      advanceOneDay(createWorld(), createEventLedger(campaignId), [undeclaredRead])
    ).toThrow(/undeclared read/);

    const undeclaredWrite = createSystem({
      id: "economy.undeclared-write",
      phase: "stockout-price-response",
      run: (_state, context) => {
        context.writer.setCountryState(countryId, {
          taxRateBasisPoints: 4_000
        });
      }
    });

    expect(() =>
      advanceOneDay(createWorld(), createEventLedger(campaignId), [undeclaredWrite])
    ).toThrow(/undeclared write/);
  });

  it("runs monthly systems on the last day of the Gregorian month", () => {
    const executions: number[] = [];
    const system = createSystem({
      id: "economy.monthly-close",
      phase: "monthly-fiscal-close",
      cadence: "monthly",
      run: (_state, context) => executions.push(context.tick)
    });

    advanceOneDay(createWorld(28), createEventLedger(campaignId, 1), [system]);
    advanceOneDay(createWorld(29), createEventLedger(campaignId, 1), [system]);

    expect(executions).toEqual([30]);
  });
});
