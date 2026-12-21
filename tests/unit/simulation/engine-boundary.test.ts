import { describe, expect, it } from "vitest";

import {
  advanceDays,
  createCampaign,
  getSnapshot,
  submitCommand
} from "../../../src/simulation";
import {
  toActorId,
  toCampaignId,
  toCommandId,
  toCountryId,
  toIdempotencyKey
} from "../../../src/simulation/domain/ids";
import type { ActorKnowledgeEntry } from "../../../src/simulation/domain/actor-knowledge";
import type { SetTaxRateCommand } from "../../../src/simulation/core/commands";
import type { WorldState } from "../../../src/simulation/domain/world-state";

interface TestCountryState {
  readonly taxRateBasisPoints: number;
}

const campaignId = toCampaignId("campaign-engine-boundary");
const countryId = toCountryId("DEU");
const actorA = toActorId("actor-DEU");
const actorB = toActorId("actor-USA");

function createWorld(seed = 2025n): WorldState<TestCountryState> {
  return {
    campaign: {
      campaignId,
      day: 0,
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

function knowledgeEntry(
  actorId: ReturnType<typeof toActorId>,
  factId: string,
  value: number | undefined,
  status: ActorKnowledgeEntry["status"] = "known"
): ActorKnowledgeEntry {
  return {
    actorId,
    factId,
    fieldId: "population.total",
    ...(value === undefined ? {} : { value }),
    unit: "persons",
    status,
    validAt: "2025-01-01T00:00:00.000Z",
    observationPeriod: {
      start: "2025-01-01T00:00:00.000Z",
      end: "2025-01-01T00:00:00.000Z"
    },
    publishedAtDay: 0,
    knownAtDay: 0,
    confidence: "high",
    sourceVersion: "source-v1",
    source: {
      publisher: "fixture",
      recordId: factId
    },
    licenseId: "fixture-license",
    checksum: "sha256:fixture",
    transformationVersion: "normalizer-v1",
    lineageIds: [`lineage:${factId}`]
  };
}

function setTaxRateCommand(
  expectedRevision: number,
  taxRateBasisPoints: number,
  commandId: string,
  idempotencyKey: string
): SetTaxRateCommand {
  return {
    type: "SetTaxRate",
    commandId: toCommandId(commandId),
    idempotencyKey: toIdempotencyKey(idempotencyKey),
    campaignId,
    expectedRevision,
    actorId: actorA,
    countryId,
    taxRateBasisPoints
  };
}

describe("public headless campaign API", () => {
  it("runs a 365-day campaign headlessly and reproduces the same state hash", () => {
    const first = createCampaign({
      initialState: createWorld(),
      systems: [],
      actorKnowledgeEntries: []
    });
    const second = createCampaign({
      initialState: createWorld(),
      systems: [],
      actorKnowledgeEntries: []
    });

    const firstResult = advanceDays(first, 365);
    const secondResult = advanceDays(second, 365);

    expect(firstResult.daysAdvanced).toBe(365);
    expect(first.day).toBe(365);
    expect(first.revision).toBe(365);
    expect(firstResult.stateHash).toBe(secondResult.stateHash);
  });

  it("rejects a stale command revision after the first command commits", () => {
    const campaign = createCampaign({
      initialState: createWorld(),
      systems: [],
      actorKnowledgeEntries: []
    });

    const accepted = submitCommand(
      campaign,
      setTaxRateCommand(0, 4_200, "cmd-tax-1", "idem-tax-1")
    );
    const rejected = submitCommand(
      campaign,
      setTaxRateCommand(0, 4_500, "cmd-tax-2", "idem-tax-2")
    );

    expect(accepted.status).toBe("accepted");
    expect(campaign.revision).toBe(1);
    expect(rejected).toMatchObject({
      status: "rejected",
      code: "STALE_REVISION",
      currentRevision: 1
    });
    expect(campaign.revision).toBe(1);
  });

  it("returns only actor-scoped knowledge and visible events, never raw WorldState", () => {
    const campaign = createCampaign({
      initialState: createWorld(),
      systems: [],
      actorKnowledgeEntries: [
        knowledgeEntry(actorA, "DEU.population", 83_000_000),
        knowledgeEntry(actorB, "USA.secret-readiness", 1_234_567),
        knowledgeEntry(actorA, "DEU.secret-intelligence", undefined, "unknown")
      ]
    });

    submitCommand(
      campaign,
      setTaxRateCommand(0, 4_200, "cmd-visible-event", "idem-visible-event")
    );

    const snapshot = getSnapshot(campaign, actorA);
    const factIds = snapshot.knowledge.entries.map((entry) => entry.factId);

    expect(snapshot.actorId).toBe(actorA);
    expect(factIds).toContain("DEU.population");
    expect(factIds).toContain("DEU.secret-intelligence");
    expect(factIds).not.toContain("USA.secret-readiness");
    expect(snapshot.knowledge.entries.find(
      (entry) => entry.factId === "DEU.secret-intelligence"
    )).toMatchObject({ status: "unknown" });
    expect(snapshot.events).toHaveLength(1);
    expect(snapshot.events[0]?.visibility).toBe("actor");
    expect("worldState" in snapshot).toBe(false);
    expect("countries" in snapshot).toBe(false);
    expect("provinces" in snapshot).toBe(false);
  });

  it("does not expose one actor's events to another actor", () => {
    const campaign = createCampaign({
      initialState: createWorld(),
      systems: [],
      actorKnowledgeEntries: []
    });

    submitCommand(
      campaign,
      setTaxRateCommand(0, 4_200, "cmd-private-a", "idem-private-a")
    );

    expect(getSnapshot(campaign, actorA).events).toHaveLength(1);
    expect(getSnapshot(campaign, actorB).events).toHaveLength(0);
  });

  it("keeps the engine module graph free from UI and platform dependencies", async () => {
    const sources = import.meta.glob(
      "../../../src/simulation/**/*.ts",
      { eager: true, query: "?raw", import: "default" }
    ) as Record<string, string>;

    expect(Object.keys(sources).length).toBeGreaterThan(0);

    const forbidden = /from\s+["'](?:react|react-dom|zustand|three|@react-three\/fiber|dexie|@supabase\/supabase-js)(?:\/[^"']*)?["']/;

    for (const [filePath, source] of Object.entries(sources)) {
      expect(source, \`forbidden dependency in \${filePath}\`).not.toMatch(forbidden);
      const browserApiAccess =
        /\b(?:window\.(?:addEventListener|removeEventListener|requestAnimationFrame|location)|document\.(?:getElementById|querySelector|createElement)|indexedDB\.(?:open|deleteDatabase)|localStorage\.(?:getItem|setItem|removeItem))\b/;
      expect(source, \`browser/platform global in \${filePath}\`).not.toMatch(
        browserApiAccess
      );
    }
  });
});
