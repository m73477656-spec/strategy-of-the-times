import { describe, expect, it } from "vitest";

import {
  normalizeGeometry,
  validateFeatureIdReferences,
  validateGeometry,
  type GeometryFeature,
  type PolygonGeometry,
  type Position
} from "../../../../src/map/geometry/validate-geometry";

const polygon = (ring: readonly Position[]): PolygonGeometry => ({
  type: "Polygon",
  coordinates: [ring]
});

describe("canonical WGS84 geometry validation", () => {
  it("detects non-adjacent self-intersections in polygon rings", () => {
    const bowTie = polygon([
      [0, 0],
      [4, 4],
      [0, 4],
      [4, 0],
      [0, 0]
    ]);

    const result = validateGeometry(bowTie);

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.code)).toContain(
      "ring-self-intersection"
    );
  });

  it("normalizes antimeridian-crossing rings without turning the short dateline edge into a world-spanning edge", () => {
    const datelinePolygon = polygon([
      [179, 10],
      [-179, 10],
      [-179, 12],
      [179, 12],
      [179, 10]
    ]);

    const normalized = normalizeGeometry(datelinePolygon);
    const validation = validateGeometry(normalized);

    expect(validation.valid).toBe(true);
    expect(normalized.type).toBe("Polygon");

    if (normalized.type !== "Polygon") {
      throw new Error("Expected a Polygon.");
    }

    expect(normalized.coordinates[0]).toHaveLength(5);
    expect(
      normalized.coordinates[0].every(
        ([longitude]) => longitude >= -180 && longitude < 180
      )
    ).toBe(true);
  });

  it("accepts valid polar rings and keeps latitudes at the WGS84 boundary", () => {
    const polar = polygon([
      [-135, 88],
      [-45, 88],
      [45, 88],
      [135, 88],
      [-135, 88]
    ]);

    const validation = validateGeometry(polar);

    expect(validation.valid).toBe(true);
    expect(() => normalizeGeometry(polygon([
      [0, 91],
      [1, 89],
      [0, 91]
    ]))).toThrow(RangeError);
  });

  it("preserves polygon holes and multipolygon component structure", () => {
    const polygonWithHole: PolygonGeometry = {
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0]
        ],
        [
          [2, 2],
          [2, 4],
          [4, 4],
          [4, 2],
          [2, 2]
        ]
      ]
    };

    const multiPolygon = {
      type: "MultiPolygon" as const,
      coordinates: [
        polygonWithHole.coordinates,
        [[
          [20, 20],
          [22, 20],
          [22, 22],
          [20, 22],
          [20, 20]
        ]]
      ]
    };

    const normalizedPolygon = normalizeGeometry(polygonWithHole);
    const normalizedMultiPolygon = normalizeGeometry(multiPolygon);

    expect(normalizedPolygon.type).toBe("Polygon");
    if (normalizedPolygon.type !== "Polygon") {
      throw new Error("Expected a Polygon.");
    }
    expect(normalizedPolygon.coordinates).toHaveLength(2);

    expect(normalizedMultiPolygon.type).toBe("MultiPolygon");
    if (normalizedMultiPolygon.type !== "MultiPolygon") {
      throw new Error("Expected a MultiPolygon.");
    }
    expect(normalizedMultiPolygon.coordinates).toHaveLength(2);
    expect(validateGeometry(normalizedMultiPolygon).valid).toBe(true);
  });

  it("rejects duplicate feature IDs and orphan parent references", () => {
    const features: readonly GeometryFeature[] = [
      {
        id: "province.DEU-001",
        parentId: "region.DEU-01",
        geometry: polygon([
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0]
        ])
      },
      {
        id: "province.DEU-001",
        parentId: "region.DEU-99",
        geometry: polygon([
          [2, 2],
          [3, 2],
          [3, 3],
          [2, 3],
          [2, 2]
        ])
      }
    ];

    const result = validateFeatureIdReferences(
      features,
      new Set(["region.DEU-01"])
    );

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.code)).toEqual(
      expect.arrayContaining(["duplicate-feature-id", "orphan-parent-reference"])
    );
  });

  it("rejects non-finite coordinates and longitude/latitude outside WGS84", () => {
    expect(() =>
      normalizeGeometry(polygon([
        [0, 0],
        [Number.NaN, 1],
        [0, 0]
      ]))
    ).toThrow(TypeError);

    expect(() =>
      normalizeGeometry(polygon([
        [0, 0],
        [181, 1],
        [0, 0]
      ]))
    ).toThrow(RangeError);
  });
});
