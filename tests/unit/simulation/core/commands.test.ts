import { describe, expect, it } from "vitest";

import {
  applyCommand,
  createCommandLedger,
  type SetTaxRateCommand
} from "../../../../src/simulation/core/commands";
import { createEventLedger } from "../../../../src/simulation/core/events";
import {
  toActorId,
  toCampaignId,
  toCommandId,
  toCountryId,
  toIdempotencyKey
} from "../../../../src/simulation/domain/ids";
import type { WorldState } from "../../../../src/simulation/domain/world-state";

interface TestCountryState {
  readonly taxRateBasisPoints: number;
}

const campaignId = toCampaignId("campaign-2025");
const countryId = toCountryId("DEU");
const actorId = toActorId("actor-DEU");

function createWorld(): WorldState<TestCountryState> {
  return {
    campaign: {
      campaignId,
      day: 0,
      revision: 0,
      rulesetVersion: "ruleset-test-v1",
      worldBaselineVersion: "baseline-test-v1",
      contentVersion: "content-test-v1",
      seed: 2025n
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

function createCommand(
  overrides: Partial<SetTaxRateCommand> = {}
): SetTaxRateCommand {
  return {
    type: "SetTaxRate",
    commandId: toCommandId("cmd-tax-deu-001"),
    idempotencyKey: toIdempotencyKey("idem-tax-deu-001"),
    campaignId,
    expectedRevision: 0,
    actorId,
    countryId,
    taxRateBasisPoints: 4_200,
    ...overrides
  };
}

describe("command application and idempotency", () => {
  it("applies a valid tax command exactly once for one idempotency key", () => {
    const state = createWorld();
    const command = createCommand();
    const commandLedger = createCommandLedger(campaignId);
    const eventLedger = createEventLedger(campaignId);

    const first = applyCommand(state, command, commandLedger, eventLedger);

    expect(first.result.status).toBe("accepted");
    expect(first.state.countries.get(countryId)?.taxRateBasisPoints).toBe(4_200);
    expect(state.countries.get(countryId)?.taxRateBasisPoints).toBe(3_500);
    expect(first.state.campaign.revision).toBe(1);
    expect(first.state.eventCursor).toBe(1);
    expect(first.eventLedger.events).toHaveLength(1);

    const duplicate = applyCommand(
      first.state,
      command,
      first.commandLedger,
      first.eventLedger
    );

    expect(duplicate.result).toMatchObject({
      status: "accepted",
      replayed: true
    });
    expect(duplicate.state).toBe(first.state);
    expect(duplicate.commandLedger).toBe(first.commandLedger);
    expect(duplicate.eventLedger).toBe(first.eventLedger);
    expect(duplicate.state.campaign.revision).toBe(1);
  });

  it("rejects an invalid tax rate with a stable reason and no state mutation", () => {
    const state = createWorld();
    const result = applyCommand(
      state,
      createCommand({ taxRateBasisPoints: 10_001 }),
      createCommandLedger(campaignId),
      createEventLedger(campaignId)
    );

    expect(result.result).toMatchObject({
      status: "rejected",
      code: "INVALID_TAX_RATE"
    });
    expect(result.state).toBe(state);
    expect(result.state.eventCursor).toBe(0);
    expect(result.eventLedger.events).toHaveLength(0);
  });

  it("records before/after values, units and command causality in an immutable event", () => {
    const state = createWorld();
    const command = createCommand();
    const result = applyCommand(
      state,
      command,
      createCommandLedger(campaignId),
      createEventLedger(campaignId)
    );

    const event = result.eventLedger.events[0];

    expect(event).toMatchObject({
      eventType: "COUNTRY_TAX_RATE_CHANGED",
      campaignId,
      tick: 0,
      sequence: 1,
      sourceSystem: "command",
      rulesetVersion: "ruleset-test-v1",
      actorId,
      targetIds: [countryId],
      commandId: command.commandId,
      causeEventIds: [],
      visibility: "actor",
      severity: "info",
      payload: {
        before: { value: 3_500, unit: "basis_points" },
        after: { value: 4_200, unit: "basis_points" }
      }
    });
    expect(Object.isFrozen(event)).toBe(true);
    expect(Object.isFrozen(event.payload)).toBe(true);
    expect(Object.isFrozen(event.payload.before)).toBe(true);
    expect(Object.isFrozen(event.targetIds)).toBe(true);
    expect(Object.isFrozen(event.visibleToActorIds)).toBe(true);
  });

  it("rejects a stale expected revision without modifying the world", () => {
    const state = createWorld();
    const result = applyCommand(
      state,
      createCommand({ expectedRevision: 1 }),
      createCommandLedger(campaignId),
      createEventLedger(campaignId)
    );

    expect(result.result).toMatchObject({
      status: "rejected",
      code: "STALE_REVISION"
    });
    expect(result.state).toBe(state);
  });

  it("does not allow reusing one command ID with a different idempotency key", () => {
    const state = createWorld();
    const command = createCommand();
    const first = applyCommand(
      state,
      command,
      createCommandLedger(campaignId),
      createEventLedger(campaignId)
    );

    const reused = applyCommand(
      first.state,
      createCommand({
        commandId: command.commandId,
        idempotencyKey: toIdempotencyKey("idem-tax-deu-002"),
        expectedRevision: 1,
        taxRateBasisPoints: 5_000
      }),
      first.commandLedger,
      first.eventLedger
    );

    expect(reused.result).toMatchObject({
      status: "rejected",
      code: "COMMAND_ID_REUSED"
    });
    expect(reused.state).toBe(first.state);
    expect(reused.eventLedger).toBe(first.eventLedger);
  });

  it("does not allow reusing one idempotency key for a different command", () => {
    const state = createWorld();
    const command = createCommand();
    const first = applyCommand(
      state,
      command,
      createCommandLedger(campaignId),
      createEventLedger(campaignId)
    );

    const altered = applyCommand(
      first.state,
      createCommand({
        commandId: toCommandId("cmd-tax-deu-002"),
        taxRateBasisPoints: 5_000,
        expectedRevision: 1
      }),
      first.commandLedger,
      first.eventLedger
    );

    expect(altered.result).toMatchObject({
      status: "rejected",
      code: "IDEMPOTENCY_KEY_REUSED"
    });
    expect(altered.state).toBe(first.state);
    expect(altered.eventLedger).toBe(first.eventLedger);
  });
});
