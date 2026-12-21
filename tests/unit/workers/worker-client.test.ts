import { describe, expect, it, vi } from "vitest";

import {
  createWorkerClient,
  WorkerClientError,
  type WorkerTransportPort
} from "../../../src/workers/worker-client";
import type { WorkerRequest, WorkerResponse } from "../../../src/workers/protocol";
import type { SaveEnvelope } from "../../../src/persistence/save-format";

class FakeTransport implements WorkerTransportPort {
  readonly sent: WorkerRequest[] = [];
  private readonly listeners = new Set<(event: { readonly data: unknown }) => void>();

  postMessage(message: WorkerRequest): void {
    this.sent.push(message);
  }

  addEventListener(
    _type: "message",
    listener: (event: { readonly data: unknown }) => void
  ): void {
    this.listeners.add(listener);
  }

  removeEventListener(
    _type: "message",
    listener: (event: { readonly data: unknown }) => void
  ): void {
    this.listeners.delete(listener);
  }

  respond(response: WorkerResponse): void {
    for (const listener of this.listeners) {
      listener({ data: response });
    }
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}

const saveEnvelope: SaveEnvelope = {
  format: "strategy-of-the-times-save",
  schemaVersion: 1,
  campaignId: "campaign-1",
  savedAt: "2025-01-03T00:00:00.000Z",
  engineVersion: "0.1.0",
  rulesetVersion: "ruleset-v1",
  worldBaselineVersion: "baseline-v1",
  contentVersion: "content-v1",
  day: 1,
  revision: 1,
  stateHash: "state-hash-1",
  payload: {
    worldState: { treasury: 1_234n },
    events: [],
    commandHistory: [],
    actorKnowledge: []
  }
};

describe("main-thread simulation worker client", () => {
  it("correlates INIT_CAMPAIGN response by requestId and captures session identity", async () => {
    const transport = new FakeTransport();
    const client = createWorkerClient(transport);

    const initialized = client.initializeCampaign({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.001",
      scenarioId: "scenario.2025",
      seed: "2025",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    expect(transport.sent[0]?.type).toBe("INIT_CAMPAIGN");
    transport.respond({
      protocolVersion: 1,
      type: "READY",
      requestId: "request.init.001",
      campaignId: "campaign-1",
      revision: 0
    });

    await expect(initialized).resolves.toMatchObject({
      type: "READY",
      campaignId: "campaign-1"
    });
    expect(client.getSession()).toEqual({
      campaignId: "campaign-1",
      actorId: "country.deu",
      revision: 0
    });
  });

  it("reports all tick progress and resolves only at the terminal tick", async () => {
    const transport = new FakeTransport();
    const client = createWorkerClient(transport);
    await initializeClient(client, transport);

    const progress = vi.fn();
    const advancing = client.advanceTicks(2, { onProgress: progress });

    const request = transport.sent.at(-1)!;
    expect(request).toMatchObject({
      type: "ADVANCE_TICKS",
      campaignId: "campaign-1",
      expectedRevision: 0,
      ticks: 2
    });

    transport.respond({
      protocolVersion: 1,
      type: "TICK_PROGRESS",
      requestId: request.requestId,
      campaignId: "campaign-1",
      day: 1,
      revision: 1,
      completedTicks: 1,
      totalTicks: 2
    });
    expect(progress).toHaveBeenCalledTimes(1);

    transport.respond({
      protocolVersion: 1,
      type: "TICK_PROGRESS",
      requestId: request.requestId,
      campaignId: "campaign-1",
      day: 2,
      revision: 2,
      completedTicks: 2,
      totalTicks: 2
    });

    await expect(advancing).resolves.toMatchObject({
      completedTicks: 2,
      revision: 2
    });
    expect(progress).toHaveBeenCalledTimes(2);
    expect(client.getSession()?.revision).toBe(2);
  });

  it("rejects stale, cross-campaign and cross-actor snapshots", async () => {
    const transport = new FakeTransport();
    const client = createWorkerClient(transport);
    await initializeClient(client, transport);

    const first = client.getSnapshot();
    let request = transport.sent.at(-1)!;
    transport.respond(actorSnapshot(request.requestId, "campaign-1", "country.deu", 1));
    await expect(first).resolves.toMatchObject({ type: "SNAPSHOT" });

    const stale = client.getSnapshot();
    request = transport.sent.at(-1)!;
    transport.respond(actorSnapshot(request.requestId, "campaign-1", "country.deu", 1));
    await expect(stale).rejects.toBeInstanceOf(WorkerClientError);

    const wrongActor = client.getSnapshot();
    request = transport.sent.at(-1)!;
    transport.respond(actorSnapshot(request.requestId, "campaign-1", "country.usa", 2));
    await expect(wrongActor).rejects.toMatchObject({ code: "CAMPAIGN_MISMATCH" });
  });

  it("persists only a save envelope matching the active committed revision", async () => {
    const transport = new FakeTransport();
    const client = createWorkerClient(transport);
    await initializeClient(client, transport);

    const repository = {
      save: vi.fn(async (_envelope: SaveEnvelope, _expectedPreviousRevision: number | null) => ({
        campaignId: "campaign-1",
        revision: 1,
        savedAt: "2025-01-03T00:00:00.000Z"
      }))
    };

    const saving = client.exportAndPersist(repository, null);
    const request = transport.sent.at(-1)!;
    transport.respond({
      protocolVersion: 1,
      type: "SAVE_DATA",
      requestId: request.requestId,
      campaignId: "campaign-1",
      revision: 0,
      saveEnvelope
    } as WorkerResponse);

    await expect(saving).rejects.toBeInstanceOf(WorkerClientError);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("accepts a matching save envelope and passes the expected previous revision", async () => {
    const transport = new FakeTransport();
    const client = createWorkerClient(transport);
    await initializeClient(client, transport);

    const repository = {
      save: vi.fn(async (_envelope: SaveEnvelope, expectedPreviousRevision: number | null) => ({
        campaignId: "campaign-1",
        revision: 1,
        savedAt: "2025-01-03T00:00:00.000Z"
      }))
    };

    const saving = client.exportAndPersist(repository, null);
    const request = transport.sent.at(-1)!;
    transport.respond({
      protocolVersion: 1,
      type: "SAVE_DATA",
      requestId: request.requestId,
      campaignId: "campaign-1",
      revision: 0,
      saveEnvelope: { ...saveEnvelope, revision: 0 }
    } as WorkerResponse);

    await expect(saving).resolves.toMatchObject({
      campaignId: "campaign-1",
      revision: 1
    });
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({ revision: 0 }),
      null
    );
  });

  it("rejects pending requests and detaches transport listeners when disposed", async () => {
    const transport = new FakeTransport();
    const client = createWorkerClient(transport);
    const pending = client.initializeCampaign({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.002",
      scenarioId: "scenario.2025",
      seed: "2025",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    client.dispose();

    await expect(pending).rejects.toBeInstanceOf(WorkerClientError);
    expect(transport.listenerCount).toBe(0);
  });
});

async function initializeClient(
  client: ReturnType<typeof createWorkerClient>,
  transport: FakeTransport
): Promise<void> {
  const initialized = client.initializeCampaign({
    protocolVersion: 1,
    type: "INIT_CAMPAIGN",
    requestId: "request.init.setup",
    scenarioId: "scenario.2025",
    seed: "2025",
    rulesetVersion: "ruleset-v1",
    worldBaselineVersion: "baseline-v1",
    contentVersion: "content-v1",
    actorId: "country.deu"
  });

  transport.respond({
    protocolVersion: 1,
    type: "READY",
    requestId: "request.init.setup",
    campaignId: "campaign-1",
    revision: 0
  });
  await initialized;
}

function actorSnapshot(
  requestId: string,
  campaignId: string,
  actorId: string,
  revision: number
): WorkerResponse {
  return {
    protocolVersion: 1,
    type: "SNAPSHOT",
    requestId,
    snapshot: {
      campaignId,
      actorId,
      asOfDay: revision,
      revision,
      visibility: "actor-scoped",
      knownFacts: []
    }
  };
}
