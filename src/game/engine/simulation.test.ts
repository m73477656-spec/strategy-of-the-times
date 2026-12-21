import { describe, expect, it } from "vitest";
import {
  advanceMonths,
  createInitialGame,
  improveRelations,
  investInInfrastructure,\n  selectPlayerCountry,
  setPlayerTaxRate,
  signTradeAgreement
} from "./model";

describe("campaign engine", () => {
  it("creates a 196-actor campaign with Germany as the default player", () => {
    const state = createInitialGame();

    expect(Object.keys(state.countries)).toHaveLength(196);
    expect(state.countries[state.playerCountryId]?.isoAlpha3).toBe("DEU");
    expect(state.date).toBe("2025-01-01T00:00:00.000Z");
  });

  it("advances the calendar and updates all countries deterministically", () => {
    const initial = createInitialGame();
    const first = advanceMonths(initial, 1);
    const replay = advanceMonths(createInitialGame(), 1);

    expect(first.date).toBe("2025-02-01T00:00:00.000Z");
    expect(first.revision).toBe(1);
    expect(first.countries).toEqual(replay.countries);
    expect(first.events.at(-1)?.title).toBe("Ежемесячный отчёт");
  });

  it("rejects out-of-range tax policy without changing state", () => {
    const initial = createInitialGame();
    const result = setPlayerTaxRate(initial, 0.9);

    expect(result.accepted).toBe(false);
    expect(result.state).toBe(initial);
  });

  it("rejects an infrastructure programme when the treasury cannot afford it", () => {
    const initial = createInitialGame();
    const player = initial.countries[initial.playerCountryId];
    const poorState = {
      ...initial,
      countries: {
        ...initial.countries,
        [player.id]: { ...player, treasury: 10 }
      }
    };
    const result = investInInfrastructure(poorState);

    expect(result.accepted).toBe(false);
    expect(result.state.countries[player.id]?.treasury).toBe(10);
  });

  it("updates bilateral relations and charges the treasury", () => {
    const initial = createInitialGame();
    const player = initial.countries[initial.playerCountryId];
    const target = Object.values(initial.countries).find((country) => country.isoAlpha3 === "FRA");
    expect(target).toBeDefined();
    if (!target) return;

    const before = player.relations[target.id] ?? 0;
    const result = improveRelations(initial, target.id);

    expect(result.accepted).toBe(true);
    expect(result.state.countries[player.id]?.relations[target.id]).toBe(Math.min(100, before + 8));
    expect(result.state.countries[player.id]?.treasury).toBe(player.treasury - 45);
  });

  it("allows the player to choose another country and rejects unknown IDs", () => {
    const initial = createInitialGame();
    const france = Object.values(initial.countries).find((country) => country.isoAlpha3 === "FRA");
    expect(france).toBeDefined();
    if (!france) return;

    const selected = selectPlayerCountry(initial, france.id);
    expect(selected.accepted).toBe(true);
    expect(selected.state.playerCountryId).toBe(france.id);

    const rejected = selectPlayerCountry(initial, "country.does-not-exist");
    expect(rejected.accepted).toBe(false);
    expect(rejected.state).toBe(initial);
  });

  it("prevents duplicate trade agreements", () => {
    const initial = createInitialGame();
    const target = Object.values(initial.countries).find((country) => country.isoAlpha3 === "FRA");
    expect(target).toBeDefined();
    if (!target) return;

    const first = signTradeAgreement(initial, target.id);
    expect(first.accepted).toBe(true);
    const second = signTradeAgreement(first.state, target.id);
    expect(second.accepted).toBe(false);
  });
});
