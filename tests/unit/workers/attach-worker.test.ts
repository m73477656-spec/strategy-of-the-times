import { describe, expect, it, vi } from "vitest";

import {
  attachSimulationWorker,
  type WorkerScopePort
} from "../../../src/workers/attach-worker";
import type { WorkerEnginePort, WorkerSessionPort } from "../../../src/workers/worker-router";

function createScope() {
  let messageListener:
    | ((event: { readonly data: unknown }) => void)
    | undefined;
  const postMessage = vi.fn();
  const addEventListener = vi.fn(
    (_type: "message", listener: (event: { readonly data: unknown }) => void) => {
      messageListener = listener;
    }
  );
  const removeEventListener = vi.fn();

  const scope: WorkerScopePort = {
    addEventListener,
    removeEventListener,
    postMessage
  };

  return {
    scope,
    postMessage,
    addEventListener,
    removeEventListener,
    emit(message: unknown) {
      messageListener?.({ data: message });
    }
  };
}

function createEngine(): WorkerEnginePort {
  const session: WorkerSessionPort = {
    campaignId: "campaign-1",
    actorId: "country.deu",
    revision: 0,
    async submitCommand() {
      return { accepted: true, revision: 1 };
    },
    async advanceTicks() {},
    async pause() {},
    async getSnapshot(actorId, asOfDay) {
      return {
        campaignId: "campaign-1",
        actorId,
        asOfDay,
        revision: 0,
        visibility: "actor-scoped",
        knownFacts: []
      };
    },
    async exportSave() {
      return {
        revision: 0,
        saveEnvelope: { format: "strategy-of-the-times-save" }
      };
    }
  };

  return {
    async createCampaign() {
      return session;
    },
    async restoreCampaign() {
      return session;
    }
  };
}

function createEngineSession(
  overrides: Partial<WorkerSessionPort> = {}
): WorkerSessionPort {
  const base = {
    campaignId: "campaign-1",
    actorId: "country.deu",
    revision: 0,
    async submitCommand() {
      return { accepted: true, revision: 1 };
    },
    async advanceTicks() {},
    async pause() {},
    async getSnapshot(actorId: string, asOfDay: number) {
      return {
        campaignId: "campaign-1",
        actorId,
        asOfDay,
        revision: 0,
        visibility: "actor-scoped" as const,
        knownFacts: []
      };
    },
    async exportSave() {
      return {
        revision: 0,
        saveEnvelope: { format: "strategy-of-the-times-save" }
      };
    }
  };
  return { ...base, ...overrides };
}

describe("simulation worker scope adapter", () => {
  it("binds the router to message events and posts validated responses", async () => {
    const fake = createScope();
    const attached = attachSimulationWorker(fake.scope, createEngine());

    const responses = await attached.handleMessage({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.attach",
      scenarioId: "scenario.2025",
      seed: "2025",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    expect(responses[0]).toMatchObject({ type: "READY" });
    expect(fake.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "READY", protocolVersion: 1 })
    );
    expect(fake.addEventListener).toHaveBeenCalledOnce();
  });

  it("streams each committed tick before a multi-tick request finishes", async () => {
    let finishTicks: (() => void) | undefined;
    let signalProgress: (() => void) | undefined;
    const progressReceived = new Promise<void>((resolve) => {
      signalProgress = resolve;
    });
    const tickGate = new Promise<void>((resolve) => {
      finishTicks = resolve;
    });
    const session = createEngineSession({
      async advanceTicks(_request, onProgress) {
        onProgress({
          day: 1,
          revision: 1,
          completedTicks: 1,
          totalTicks: 2
        });
        signalProgress?.();
        await tickGate;
      }
    });
    const fake = createScope();
    const attached = attachSimulationWorker(fake.scope, {
      async createCampaign() {
        return session;
      },
      async restoreCampaign() {
        return session;
      }
    });

    await attached.handleMessage({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.stream",
      scenarioId: "scenario.2025",
      seed: "3",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    const advancing = attached.handleMessage({
      protocolVersion: 1,
      type: "ADVANCE_TICKS",
      requestId: "request.advance.stream",
      campaignId: "campaign-1",
      expectedRevision: 0,
      ticks: 2
    });

    await progressReceived;
    expect(fake.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "TICK_PROGRESS",
        completedTicks: 1,
        totalTicks: 2
      })
    );

    finishTicks?.();
    await advancing;
  });

  it("removes its event listener when disposed", () => {
    const fake = createScope();
    const attached = attachSimulationWorker(fake.scope, createEngine());

    attached.dispose();

    expect(fake.removeEventListener).toHaveBeenCalledOnce();
  });
});
