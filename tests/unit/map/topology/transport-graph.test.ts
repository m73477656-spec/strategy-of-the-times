import { describe, expect, it } from "vitest";

import {
  buildTransportGraph,
  classifyProvinceConnectivity,
  isTransportEdgeTraversable,
  type TransportEdgeDefinition
} from "../../../../src/simulation/domain/transport-graph";
import { toProvinceId } from "../../../../src/simulation/domain/ids";

const mainland = toProvinceId("province.DEU-MAIN");
const port = toProvinceId("province.DEU-PORT");
const island = toProvinceId("province.DEU-ISLAND");
const disconnected = toProvinceId("province.DEU-REMOTE");

function edge(
  overrides: Partial<TransportEdgeDefinition> = {}
): TransportEdgeDefinition {
  return {
    id: "route.main-port",
    fromProvinceId: mainland,
    toProvinceId: port,
    edgeType: "road",
    capacityPerDay: 1_000,
    legalAccess: true,
    distanceKm: 20,
    timeFactor: 1,
    bidirectional: true,
    sourceLineageIds: ["fixture:route:001"],
    ...overrides
  };
}

describe("typed transport graph", () => {
  it("requires explicit legal access and positive capacity for sea lanes", () => {
    expect(() =>
      buildTransportGraph(
        [mainland, island],
        [
          edge({
            id: "route.sea.missing-access",
            toProvinceId: island,
            edgeType: "sea-lane",
            legalAccess: undefined as never
          })
        ]
      )
    ).toThrow(/legal access/i);

    expect(() =>
      buildTransportGraph(
        [mainland, island],
        [
          edge({
            id: "route.sea.no-capacity",
            toProvinceId: island,
            edgeType: "sea-lane",
            capacityPerDay: 0
          })
        ]
      )
    ).toThrow(/capacity/i);
  });

  it("does not traverse edges that are legally inaccessible", () => {
    const graph = buildTransportGraph(
      [mainland, port],
      [edge({ legalAccess: false })]
    );

    expect(isTransportEdgeTraversable(graph.edges[0]!)).toBe(false);
    expect(
      classifyProvinceConnectivity(graph, [mainland]).find(
        (item) => item.provinceId === port
      )?.status
    ).toBe("isolated");
  });

  it("connects an enclave through an explicitly legal sea lane", () => {
    const graph = buildTransportGraph(
      [mainland, port, island, disconnected],
      [
        edge(),
        edge({
          id: "route.port-island",
          fromProvinceId: port,
          toProvinceId: island,
          edgeType: "sea-lane",
          capacityPerDay: 500,
          legalAccess: true,
          distanceKm: 45,
          timeFactor: 1.4
        })
      ]
    );

    const connectivity = classifyProvinceConnectivity(graph, [mainland]);
    expect(connectivity.find((item) => item.provinceId === island)?.status).toBe(
      "connected"
    );
    expect(
      connectivity.find((item) => item.provinceId === disconnected)?.status
    ).toBe("isolated");
  });

  it("rejects transport edges that reference missing province nodes", () => {
    expect(() =>
      buildTransportGraph(
        [mainland, port],
        [
          edge({
            toProvinceId: island
          })
        ]
      )
    ).toThrow(/unknown province/i);
  });

  it("keeps typed transport attributes and canonical edge order", () => {
    const graph = buildTransportGraph(
      [mainland, port, island],
      [
        edge({ id: "route.z-road" }),
        edge({
          id: "route.a-rail",
          edgeType: "rail",
          capacityPerDay: 2_500,
          distanceKm: 22,
          timeFactor: 0.8
        })
      ]
    );

    expect(graph.edges.map((item) => item.id)).toEqual([
      "route.a-rail",
      "route.z-road"
    ]);
    expect(graph.edges[0]).toMatchObject({
      edgeType: "rail",
      capacityPerDay: 2_500,
      legalAccess: true,
      distanceKm: 22,
      timeFactor: 0.8
    });
  });
});
