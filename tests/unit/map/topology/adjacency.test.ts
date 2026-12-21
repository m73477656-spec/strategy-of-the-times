import { describe, expect, it } from "vitest";

import {
  buildLandAdjacency,
  type ProvinceGeometryRecord
} from "../../../../src/map/topology/build-adjacency";
import { toProvinceId } from "../../../../src/simulation/domain/ids";

const rectangle = (
  west: number,
  south: number,
  east: number,
  north: number
) => ({
  type: "Polygon" as const,
  coordinates: [[
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south]
  ]] as const
});

describe("province land adjacency", () => {
  it("creates a land edge for a shared boundary with positive length", () => {
    const provinces: readonly ProvinceGeometryRecord[] = [
      {
        provinceId: toProvinceId("province.DEU-001"),
        geometry: rectangle(0, 0, 1, 1)
      },
      {
        provinceId: toProvinceId("province.DEU-002"),
        geometry: rectangle(1, 0, 2, 1)
      }
    ];

    const edges = buildLandAdjacency(provinces);

    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({
      edgeType: "land",
      fromProvinceId: toProvinceId("province.DEU-001"),
      toProvinceId: toProvinceId("province.DEU-002")
    });
    expect(edges[0]?.sharedBoundaryLengthKm).toBeGreaterThan(0);
  });

  it("does not create a land edge for polygons touching only at one corner", () => {
    const provinces: readonly ProvinceGeometryRecord[] = [
      {
        provinceId: toProvinceId("province.CORNER-A"),
        geometry: rectangle(0, 0, 1, 1)
      },
      {
        provinceId: toProvinceId("province.CORNER-B"),
        geometry: rectangle(1, 1, 2, 2)
      }
    ];

    expect(buildLandAdjacency(provinces)).toHaveLength(0);
  });

  it("aggregates partial collinear shared segments deterministically", () => {
    const provinces: readonly ProvinceGeometryRecord[] = [
      {
        provinceId: toProvinceId("province.PARTIAL-A"),
        geometry: rectangle(0, 0, 1, 2)
      },
      {
        provinceId: toProvinceId("province.PARTIAL-B"),
        geometry: rectangle(1, 0.5, 2, 1.5)
      }
    ];

    const first = buildLandAdjacency(provinces);
    const second = buildLandAdjacency([...provinces].reverse());

    expect(first).toHaveLength(1);
    expect(first).toEqual(second);
    expect(first[0]?.sharedBoundaryLengthKm).toBeGreaterThan(0);
  });

  it("rejects duplicate province IDs in the topology input", () => {
    const id = toProvinceId("province.DUPLICATE");
    const provinces: readonly ProvinceGeometryRecord[] = [
      { provinceId: id, geometry: rectangle(0, 0, 1, 1) },
      { provinceId: id, geometry: rectangle(1, 0, 2, 1) }
    ];

    expect(() => buildLandAdjacency(provinces)).toThrow(/duplicate/i);
  });
});
