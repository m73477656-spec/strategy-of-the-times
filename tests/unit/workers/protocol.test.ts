import { describe, expect, it } from "vitest";

import {
  compareSnapshotFreshness,
  parseWorkerRequest,
  parseWorkerResponse,
  WorkerProtocolError,
  type WorkerRequest,
  type WorkerSnapshot
} from "../../../src/workers/protocol";

describe("versioned simulation worker protocol", () => {
  it("parses a versioned init request with a deterministic seed string", () => {
    const request = parseWorkerRequest({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      requestId: "request.init.001",
      scenarioId: "scenario.2025",
      seed: "2025",
      rulesetVersion: "ruleset-v1",
      worldBaselineVersion: "world-baseline-v1",
      contentVersion: "content-v1",
      actorId: "country.deu"
    });

    expect(request).toMatchObject({
      protocolVersion: 1,
      type: "INIT_CAMPAIGN",
      seed: "2025",
      actorId: "country.deu"
    });
  });

  it("rejects unsupported protocol versions and malformed request IDs", () => {
    expect(() =>
      parseWorkerRequest({
        protocolVersion: 2,
        type: "PAUSE",
        requestId: "request.pause.001",
        campaignId: "campaign-1"
      })
    ).toThrow(WorkerProtocolError);

    expect(() =>
      parseWorkerRequest({
        protocolVersion: 1,
        type: "PAUSE",
        requestId: "",
        campaignId: "campaign-1"
      })
    ).toThrow(WorkerProtocolError);
  });

  it("bounds daily advance requests and rejects stale expected revisions", () => {
    expect(() =>
      parseWorkerRequest({
        protocolVersion: 1,
        type: "ADVANCE_TICKS",
        requestId: "request.advance.001",
        campaignId: "campaign-1",
        expectedRevision: 4,
        ticks: 0
      })
    ).toThrow(WorkerProtocolError);

    expect(() =>
      parseWorkerRequest({
        protocolVersion: 1,
        type: "ADVANCE_TICKS",
        requestId: "request.advance.002",
        campaignId: "campaign-1",
        expectedRevision: -1,
        ticks: 365
      })
    ).toThrow(WorkerProtocolError);
  });

  it("requires actor identity for actor-scoped snapshot requests", () => {
    expect(() =>
      parseWorkerRequest({
        protocolVersion: 1,
        type: "GET_SNAPSHOT",
        requestId: "request.snapshot.001",
        campaignId: "campaign-1",
        asOfDay: 0
      })
    ).toThrow(WorkerProtocolError);
  });

  it("rejects out-of-order and cross-campaign snapshots", () => {
    const current: WorkerSnapshot = {
      campaignId: "campaign-1",
      actorId: "country.deu",
      asOfDay: 5,
      revision: 10,
      visibility: "actor-scoped",
      knownFacts: []
    };

    const stale = {
      ...current,
      revision: 9
    };
    const otherCampaign = {
      ...current,
      campaignId: "campaign-2",
      revision: 11
    };
    const newer = {
      ...current,
      revision: 11
    };

    expect(compareSnapshotFreshness(current, stale)).toBe("stale");
    expect(compareSnapshotFreshness(current, otherCampaign)).toBe(
      "wrong-campaign"
    );
    expect(compareSnapshotFreshness(current, newer)).toBe("accept");
  });

  it("parses stable protocol errors without exposing raw engine objects", () => {
    const response = parseWorkerResponse({
      protocolVersion: 1,
      type: "ENGINE_ERROR",
      requestId: "request.advance.003",
      campaignId: "campaign-1",
      code: "STALE_REVISION",
      message: "Expected revision 3, current revision 4.",
      retriable: true
    });

    expect(response).toMatchObject({
      type: "ENGINE_ERROR",
      code: "STALE_REVISION",
      retriable: true
    });
  });

  it("does not allow raw world-state payloads in snapshot responses", () => {
    expect(() =>
      parseWorkerResponse({
        protocolVersion: 1,
        type: "SNAPSHOT",
        requestId: "request.snapshot.002",
        snapshot: {
          campaignId: "campaign-1",
          actorId: "country.deu",
          asOfDay: 0,
          revision: 1,
          visibility: "omniscient",
          knownFacts: [],
          worldState: {}
        }
      })
    ).toThrow(WorkerProtocolError);
  });
});
