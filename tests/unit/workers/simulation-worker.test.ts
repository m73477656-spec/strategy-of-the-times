import { describe, expect, it, vi } from "vitest";

import {
  bindSimulationWorker,
  type SimulationWorkerPort
} from "../../../src/workers/simulation-worker";
import type {
  SimulationWorkerRequest,
  SimulationWorkerResponse
} from "../../../src/workers/worker-protocol";

class MemoryWorkerPort implements SimulationWorkerPort {
  private listener:
    | ((event: { readonly data: SimulationWorkerRequest }) => void)
    | undefined;

  readonly messages: SimulationWorkerResponse[] = [];

  private readonly waiters: Array<{
    readonly predicate: (message: SimulationWorkerResponse) => boolean;
    readonly resolve: (message: SimulationWorkerResponse) => void;
  }> = [];

  addEventListener(
    _type: "message",
    listener: (event: { readonly data: SimulationWorkerRequest }) => void
  ): void {
    this.listener = listener;
  }

  removeEventListener(
    _type: "message",
    listener: (event: { readonly data: SimulationWorkerRequest }) => void
  ): void {
    if (this.listener === listener) {
      this.listener = undefined;
    }
  }

  postMessage(message: SimulationWorkerResponse): void {
    this.messages.push(message);

    for (let index = this.waiters.length - 1; index >= 0; index -= 1) {
      const waiter = this.waiters[index];
      if (waiter && waiter.predicate(message)) {
        this.waiters.splice(index, 1);
        waiter.resolve(message);
      }
    }
  }

  receive(request: SimulationWorkerRequest): void {
    if (!this.listener) {
      throw new Error("Worker listener is not attached.");
    }

    this.listener({ data: request });
  }

  waitFor(
    predicate: (message: SimulationWorkerResponse) => boolean
  ): Promise<SimulationWorkerResponse> {
    const current = this.messages.find(predicate);
    if (current) {
      return Promise.resolve(current);
    }

    return new Promise((resolve) => {
      this.waiters.push({ predicate, resolve });
    });
  }

  waitForRequest(requestId: string): Promise<SimulationWorkerResponse> {
    return this.waitFor((message) => message.requestId === requestId);
  }
}

const bootstrap = {
  campaign: {
    campaignId: "campaign-worker",
    day: 0,
    revision: 0,
    rulesetVersion: "ruleset-worker-v1",
    worldBaselineVersion: "baseline-worker-v1",
    contentVersion: "content-worker-v1",
    seed: "2025"
  },
  countries: [["DEU", { taxRateBasisPoints: 3_500 }]] as const,
  actorKnowledgeEntries: [
    {
      actorId: "actor-DEU",
      factId: "DEU.population",
      fieldId: "population.total",
      value: 83_000_000,
      unit: "persons",
      status: "known" as const,
      validAt: "2025-01-01T00:00:00.000Z",
      observationPeriod: {
        start: "2025-01-01T00:00:00.000Z",
        end: "2025-01-01T00:00:00.000Z"
      },
      publishedAtDay: 0,
      knownAtDay: 0,
      confidence: "high" as const,
      sourceVersion: "source-v1",
      source: { publisher: "fixture", recordId: "DEU.population" },
      licenseId: "fixture-license",
      checksum: "sha256:fixture",
      transformationVersion: "normalizer-v1",
      lineageIds: ["lineage:population"]
    }
  ]
};

function initRequest(requestId = "request-init"): SimulationWorkerRequest {
  return {
    type: "INIT_CAMPAIGN",
    requestId,
    payload: bootstrap
  };
}

describe("simulation worker protocol", () => {
  it("initializes a campaign and returns only the requesting actor's snapshot", async () => {
    const port = new MemoryWorkerPort();
    const dispose = bindSimulationWorker(port, { yieldControl: async () => undefined });

    port.receive(initRequest());
    const ready = await port.waitForRequest("request-init");

    expect(ready).toMatchObject({
      type: "READY",
      campaignId: "campaign-worker",
      day: 0,
      revision: 0
    });

    port.receive({
      type: "GET_SNAPSHOT",
      requestId: "request-snapshot",
      campaignId: "campaign-worker",
      actorId: "actor-DEU",
      asOfTick: 0
    });

    const snapshot = await port.waitForRequest("request-snapshot");
    expect(snapshot).toMatchObject({
      type: "SNAPSHOT",
      snapshot: {
        actorId: "actor-DEU",
        day: 0,
        knowledge: {
          entries: [{ factId: "DEU.population" }]
        }
      }
    });
    expect(snapshot).not.toHaveProperty("worldState");
    dispose();
  });

  it("serializes requests and rejects stale expected revisions", async () => {
    const port = new MemoryWorkerPort();
    const dispose = bindSimulationWorker(port, { yieldControl: async () => undefined });

    port.receive(initRequest());

    await port.waitForRequest("request-init");

    port.receive({
      type: "ADVANCE_TICKS",
      requestId: "advance-one",
      campaignId: "campaign-worker",
      expectedRevision: 0,
      ticks: 1
    });
    const advance = await port.waitForRequest("advance-one");

    expect(advance).toMatchObject({
      type: "TICK_PROGRESS",
      status: "completed",
      ticksAdvanced: 1,
      day: 1,
      revision: 1
    });

    port.receive({
      type: "SUBMIT_COMMAND",
      requestId: "stale-command",
      campaignId: "campaign-worker",
      expectedRevision: 0,
      command: {
        type: "SetTaxRate",
        commandId: "command-stale",
        idempotencyKey: "idempotency-stale",
        campaignId: "campaign-worker",
        expectedRevision: 0,
        actorId: "actor-DEU",
        countryId: "DEU",
        taxRateBasisPoints: 4_200
      }
    });

    const stale = await port.waitForRequest("stale-command");
    expect(stale).toMatchObject({
      type: "ENGINE_ERROR",
      code: "STALE_REVISION"
    });
    dispose();
  });

  it("pauses a long-running advance between committed daily ticks", async () => {
    const port = new MemoryWorkerPort();
    let releaseYield: (() => void) | undefined;
    const yieldControl = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          releaseYield = resolve;
        })
    );
    const dispose = bindSimulationWorker(port, { yieldControl });

    port.receive(initRequest());
    await port.waitForRequest("request-init");

    port.receive({
      type: "ADVANCE_TICKS",
      requestId: "advance-long",
      campaignId: "campaign-worker",
      expectedRevision: 0,
      ticks: 5
    });

    await vi.waitFor(() => {
      expect(yieldControl).toHaveBeenCalledTimes(1);
    });

    port.receive({
      type: "PAUSE",
      requestId: "pause-request",
      campaignId: "campaign-worker"
    });

    const pauseResponse = await port.waitForRequest("pause-request");
    expect(pauseResponse).toMatchObject({
      type: "TICK_PROGRESS",
      status: "paused",
      ticksAdvanced: 1,
      day: 1,
      revision: 1
    });

    releaseYield?.();

    const advanceResponse = await port.waitForRequest("advance-long");
    expect(advanceResponse).toMatchObject({
      type: "TICK_PROGRESS",
      status: "paused",
      ticksAdvanced: 1,
      day: 1,
      revision: 1
    });
    dispose();
  });

  it("does not allow a second initialization or an unsupported save operation", async () => {
    const port = new MemoryWorkerPort();
    const dispose = bindSimulationWorker(port, { yieldControl: async () => undefined });

    port.receive(initRequest());
    await port.waitForRequest("request-init");

    port.receive(initRequest("request-init-again"));
    const secondInit = await port.waitForRequest("request-init-again");
    expect(secondInit).toMatchObject({
      type: "ENGINE_ERROR",
      code: "ALREADY_INITIALIZED"
    });

    port.receive({
      type: "EXPORT_SAVE",
      requestId: "request-export",
      campaignId: "campaign-worker"
    });
    const exportResponse = await port.waitForRequest("request-export");
    expect(exportResponse).toMatchObject({
      type: "ENGINE_ERROR",
      code: "SAVE_NOT_IMPLEMENTED"
    });
    dispose();
  });

  it("rejects malformed bootstrap seed and duplicate country IDs", async () => {
    const port = new MemoryWorkerPort();
    const dispose = bindSimulationWorker(port, { yieldControl: async () => undefined });

    port.receive({
      ...initRequest("invalid-seed"),
      payload: {
        ...bootstrap,
        campaign: { ...bootstrap.campaign, seed: "20.25" }
      }
    });
    const invalidSeed = await port.waitForRequest("invalid-seed");
    expect(invalidSeed).toMatchObject({
      type: "ENGINE_ERROR",
      code: "INVALID_CAMPAIGN_BOOTSTRAP"
    });

    port.receive({
      ...initRequest("duplicate-country"),
      payload: {
        ...bootstrap,
        countries: [
          ["DEU", { taxRateBasisPoints: 3_500 }],
          ["DEU", { taxRateBasisPoints: 4_000 }]
        ]
      }
    });
    const duplicateCountry = await port.waitForRequest("duplicate-country");
    expect(duplicateCountry).toMatchObject({
      type: "ENGINE_ERROR",
      code: "INVALID_CAMPAIGN_BOOTSTRAP"
    });
    dispose();
  });
});
