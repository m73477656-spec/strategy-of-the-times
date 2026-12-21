import { describe, expect, it, vi } from "vitest";

import {
  createWorkerMessageRouter,
  type WorkerEnginePort,
  type WorkerSessionPort
} from "../../../src/workers/worker-router";
import type {
  AdvanceTicksRequest,
  SubmitCommandRequest,
  WorkerSnapshot
} from "../../../src/workers/protocol";

function createFakeSession(): WorkerSessionPort {
  let day = 0;
  let revision = 0;
  const campaignId = "campaign-1";
  const actorId = "country.deu";

  return {
    campaignId,
    actorId,
    get revision() {
      return revision;
    },
    async submitCommand(request: SubmitCommandRequest) {
      revision += 1;
      return {
        accepted: true,
        revision,
        effectiveDay: day
      };
    },
    async advanceTicks(
      request: AdvanceTicksRequest,
      onProgress
    ) {
      for (let index = 1; index <= request.ticks; index += 1) {
        day += 1;
        revision += 1;
        onProgress({
          day,
          revision,
          completedTicks: index,
          totalTicks: request.ticks
        });
      }
    },
    async pause() {},
    async getSnapshot(requestedActorId, asOfDay): Promise<WorkerSnapshot> {
      return {
        campaignId,
        actorId: requestedActorId,
        asOfDay,
        revision,
        visibility: "actor-scoped",
        knownFacts: [
          {
            factId: "fact.population.deu",
            value: 84_000_000,
            unit: "persons",
            status: "estimated",
            confidence: 0.9
          }
        ]
      };
    },
    async exportSave() {
      return {
        revision,
        saveEnvelope: {
          format: "strategy-of-the-times-save",
          campaignId
        }
      };
    }
  };
}

function createFakeEngine(session: WorkerSessionPort): WorkerEnginePort {
  return {
    async createCampaign() {
      return session;
    },
    async restoreCampaign() {
      return session;
    }
  };
}

describe("serialized simulation worker router", () => {
  it("initializes a campaign and serves an actor-scoped snapshot", async () => {
    const session = createFakeSession();
    const router = createWorkerMessageRouter(createFakeEngine(session));

    const ready = await router.handle({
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

    expect(ready[0]).toMatchObject({
      type: "READY",
      campaignId: "campaign-1",
      revision: 0
    });

    const snapshot = await router.handle({
      protocolVersion: 1,
      type: "GET_SNAPSHOT",
      requestId: "request.snapshot.001",
      campaignId: "campaign-1",
      actorId: "country.deu",
      asOfDay: 0
    });

    expect(snapshot[0]).toMatchObject({
      type: "SNAPSHOT",
      snapshot: {
        actorId: "country.deu",
        visibility: "actor-scoped",
        knownFacts: [{ factId: "fact.population.deu" }]
      }
    });
  });

  it("rejects cross-campaign commands and stale revisions with stable codes", async () => {
    const router = createWorkerMessageRouter(createFakeEngine(createFakeSession()));

    await router.handle({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.002",
      scenarioId: "scenario.2025",
      seed: "1",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    const wrongCampaign = await router.handle({
      protocolVersion: 1,
      type: "ADVANCE_TICKS",
      requestId: "request.advance.001",
      campaignId: "campaign-2",
      expectedRevision: 0,
      ticks: 1
    });
    const staleRevision = await router.handle({
      protocolVersion: 1,
      type: "ADVANCE_TICKS",
      requestId: "request.advance.002",
      campaignId: "campaign-1",
      expectedRevision: 9,
      ticks: 1
    });

    expect(wrongCampaign[0]).toMatchObject({
      type: "ENGINE_ERROR",
      code: "CAMPAIGN_MISMATCH"
    });
    expect(staleRevision[0]).toMatchObject({
      type: "ENGINE_ERROR",
      code: "STALE_REVISION"
    });
  });

  it("serializes commands and tick advancement in request arrival order", async () => {
    const session = createFakeSession();
    const submit = vi.spyOn(session, "submitCommand");
    const router = createWorkerMessageRouter(createFakeEngine(session));

    await router.handle({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.003",
      scenarioId: "scenario.2025",
      seed: "77",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    const commandPromise = router.handle({
      protocolVersion: 1,
      type: "SUBMIT_COMMAND",
      requestId: "request.command.001",
      campaignId: "campaign-1",
      expectedRevision: 0,
      commandId: "command.tax.001",
      idempotencyKey: "command.tax.001",
      command: { type: "SetTaxRate", countryId: "country.deu", basisPoints: 1500 }
    });
    const advancePromise = router.handle({
      protocolVersion: 1,
      type: "ADVANCE_TICKS",
      requestId: "request.advance.003",
      campaignId: "campaign-1",
      expectedRevision: 1,
      ticks: 2
    });

    const [command, advance] = await Promise.all([commandPromise, advancePromise]);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(command[0]).toMatchObject({ type: "COMMAND_RESULT", accepted: true, revision: 1 });
    expect(advance).toHaveLength(2);
    expect(advance[0]).toMatchObject({ type: "TICK_PROGRESS", completedTicks: 1 });
    expect(advance[1]).toMatchObject({ type: "TICK_PROGRESS", completedTicks: 2, revision: 3 });
  });

  it("does not allow a session to serve another actor's private snapshot", async () => {
    const router = createWorkerMessageRouter(createFakeEngine(createFakeSession()));

    await router.handle({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.004",
      scenarioId: "scenario.2025",
      seed: "77",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    const response = await router.handle({
      protocolVersion: 1,
      type: "GET_SNAPSHOT",
      requestId: "request.snapshot.003",
      campaignId: "campaign-1",
      actorId: "country.usa",
      asOfDay: 0
    });

    expect(response[0]).toMatchObject({
      type: "ENGINE_ERROR",
      code: "CAMPAIGN_MISMATCH"
    });
  });

  it("rejects a snapshot from a different actor even when it is the first snapshot", async () => {
    const baseSession = createFakeSession();
    const badSession: WorkerSessionPort = {
      ...baseSession,
      async getSnapshot() {
        return {
          campaignId: "campaign-1",
          actorId: "country.usa",
          asOfDay: 0,
          revision: 0,
          visibility: "actor-scoped",
          knownFacts: []
        };
      }
    };
    const router = createWorkerMessageRouter(createFakeEngine(badSession));

    await router.handle({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.leak",
      scenarioId: "scenario.2025",
      seed: "3",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    const response = await router.handle({
      protocolVersion: 1,
      type: "GET_SNAPSHOT",
      requestId: "request.snapshot.leak",
      campaignId: "campaign-1",
      actorId: "country.deu",
      asOfDay: 0
    });

    expect(response[0]).toMatchObject({
      type: "ENGINE_ERROR",
      code: "CAMPAIGN_MISMATCH"
    });
  });

  it("exports a committed save at the requested revision", async () => {
    const router = createWorkerMessageRouter(createFakeEngine(createFakeSession()));

    await router.handle({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.005",
      scenarioId: "scenario.2025",
      seed: "77",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    const response = await router.handle({
      protocolVersion: 1,
      type: "EXPORT_SAVE",
      requestId: "request.save.001",
      campaignId: "campaign-1",
      expectedRevision: 0
    });

    expect(response[0]).toMatchObject({
      type: "SAVE_DATA",
      campaignId: "campaign-1",
      revision: 0,
      saveEnvelope: { format: "strategy-of-the-times-save" }
    });
  });
});
