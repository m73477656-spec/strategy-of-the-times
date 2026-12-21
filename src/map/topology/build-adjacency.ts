import {
  normalizeGeometry,
  validateGeometry,
  type GeoGeometry,
  type Position
} from "../geometry/validate-geometry";
import type { ProvinceId } from "../../simulation/domain/ids";

export interface ProvinceGeometryRecord {
  readonly provinceId: ProvinceId;
  readonly geometry: GeoGeometry;
}

export interface LandAdjacencyEdge {
  readonly id: string;
  readonly fromProvinceId: ProvinceId;
  readonly toProvinceId: ProvinceId;
  readonly edgeType: "land";
  readonly sharedBoundaryLengthKm: number;
}

interface Point2D {
  readonly x: number;
  readonly y: number;
}

interface Segment {
  readonly start: Position;
  readonly end: Position;
}

const SHARED_LINE_TOLERANCE = 1e-8;
const MINIMUM_SHARED_BOUNDARY_KM = 1e-5;
const EARTH_MEAN_RADIUS_KM = 6_371.0088;

function asciiCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function shortestLongitudeDelta(start: number, end: number): number {
  let delta = end - start;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta;
}

function unwrapNear(longitude: number, reference: number): number {
  let result = longitude;
  while (result - reference > 180) result -= 360;
  while (result - reference < -180) result += 360;
  return result;
}

function boundarySegments(geometry: GeoGeometry): readonly Segment[] {
  const normalized = normalizeGeometry(geometry);
  const validation = validateGeometry(normalized);
  if (!validation.valid) {
    throw new TypeError(
      `Cannot build adjacency from invalid province geometry: ${validation.errors
        .map((error) => error.message)
        .join(" ")}`
    );
  }

  const exteriorRings =
    normalized.type === "Polygon"
      ? [normalized.coordinates[0]!]
      : normalized.coordinates.map((polygon) => polygon[0]!);

  const segments: Segment[] = [];
  for (const ring of exteriorRings) {
    for (let index = 0; index < ring.length - 1; index += 1) {
      segments.push({
        start: ring[index]!,
        end: ring[index + 1]!
      });
    }
  }

  return segments;
}

function projectSegment(
  segment: Segment,
  referenceLongitude: number,
  latitudeScale: number
): readonly [Point2D, Point2D] {
  const startLongitude = unwrapNear(segment.start[0], referenceLongitude);
  const endLongitude =
    startLongitude +
    shortestLongitudeDelta(segment.start[0], segment.end[0]);

  return [
    { x: startLongitude * latitudeScale, y: segment.start[1] },
    { x: endLongitude * latitudeScale, y: segment.end[1] }
  ];
}

function subtract(left: Point2D, right: Point2D): Point2D {
  return { x: left.x - right.x, y: left.y - right.y };
}

function dot(left: Point2D, right: Point2D): number {
  return left.x * right.x + left.y * right.y;
}

function cross(left: Point2D, right: Point2D): number {
  return left.x * right.y - left.y * right.x;
}

function interpolate(start: Point2D, end: Point2D, amount: number): Point2D {
  return {
    x: start.x + (end.x - start.x) * amount,
    y: start.y + (end.y - start.y) * amount
  };
}

function normalizeLongitude(longitude: number): number {
  let normalized = ((longitude + 180) % 360 + 360) % 360 - 180;
  if (Math.abs(normalized - 180) < 1e-10) normalized = -180;
  return normalized;
}

function haversineKm(start: Position, end: Position): number {
  const radians = Math.PI / 180;
  const latitude1 = start[1] * radians;
  const latitude2 = end[1] * radians;
  const deltaLatitude = (end[1] - start[1]) * radians;
  const deltaLongitude = shortestLongitudeDelta(start[0], end[0]) * radians;
  const haversine =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(latitude1) *
      Math.cos(latitude2) *
      Math.sin(deltaLongitude / 2) ** 2;
  const centralAngle =
    2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  return EARTH_MEAN_RADIUS_KM * centralAngle;
}

function sharedSegmentLengthKm(left: Segment, right: Segment): number {
  const meanLatitude =
    (left.start[1] + left.end[1] + right.start[1] + right.end[1]) / 4;
  const latitudeScale = Math.max(
    1e-6,
    Math.cos((meanLatitude * Math.PI) / 180)
  );
  const referenceLongitude =
    (left.start[0] +
      left.start[0] +
      shortestLongitudeDelta(left.start[0], left.end[0])) /
    2;

  const [a, b] = projectSegment(left, referenceLongitude, latitudeScale);
  const [c, d] = projectSegment(right, referenceLongitude, latitudeScale);
  const direction = subtract(b, a);
  const lengthSquared = dot(direction, direction);
  if (lengthSquared <= 1e-20) return 0;

  const length = Math.sqrt(lengthSquared);
  const distanceToLineC = Math.abs(cross(direction, subtract(c, a))) / length;
  const distanceToLineD = Math.abs(cross(direction, subtract(d, a))) / length;
  if (
    distanceToLineC > SHARED_LINE_TOLERANCE ||
    distanceToLineD > SHARED_LINE_TOLERANCE
  ) {
    return 0;
  }

  const tC = dot(subtract(c, a), direction) / lengthSquared;
  const tD = dot(subtract(d, a), direction) / lengthSquared;
  const overlapStart = Math.max(0, Math.min(tC, tD));
  const overlapEnd = Math.min(1, Math.max(tC, tD));
  if (overlapEnd - overlapStart <= 1e-10) return 0;

  const start = interpolate(a, b, overlapStart);
  const end = interpolate(a, b, overlapEnd);
  const startPosition: Position = [
    normalizeLongitude(start.x / latitudeScale),
    start.y
  ];
  const endPosition: Position = [
    normalizeLongitude(end.x / latitudeScale),
    end.y
  ];
  return haversineKm(startPosition, endPosition);
}

/**
 * Builds deterministic undirected land adjacency from positive shared outer
 * boundary segments. Polygon holes do not create land adjacency, and a
 * corner-only touch has zero shared length and is intentionally ignored.
 */
export function buildLandAdjacency(
  provinces: readonly ProvinceGeometryRecord[]
): readonly LandAdjacencyEdge[] {
  const sortedProvinces = [...provinces].sort((left, right) =>
    asciiCompare(left.provinceId, right.provinceId)
  );

  const seenIds = new Set<string>();
  const segmentsByProvince = new Map<ProvinceId, readonly Segment[]>();

  for (const province of sortedProvinces) {
    if (seenIds.has(province.provinceId)) {
      throw new TypeError(
        `Duplicate province ID in adjacency input: ${province.provinceId}.`
      );
    }
    seenIds.add(province.provinceId);
    segmentsByProvince.set(
      province.provinceId,
      boundarySegments(province.geometry)
    );
  }

  const edges: LandAdjacencyEdge[] = [];
  for (let leftIndex = 0; leftIndex < sortedProvinces.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < sortedProvinces.length;
      rightIndex += 1
    ) {
      const left = sortedProvinces[leftIndex]!;
      const right = sortedProvinces[rightIndex]!;
      const leftSegments = segmentsByProvince.get(left.provinceId) ?? [];
      const rightSegments = segmentsByProvince.get(right.provinceId) ?? [];
      let sharedLengthKm = 0;

      for (const leftSegment of leftSegments) {
        for (const rightSegment of rightSegments) {
          sharedLengthKm += sharedSegmentLengthKm(leftSegment, rightSegment);
        }
      }

      if (sharedLengthKm > MINIMUM_SHARED_BOUNDARY_KM) {
        edges.push(
          Object.freeze({
            id: `land:${left.provinceId}:${right.provinceId}`,
            fromProvinceId: left.provinceId,
            toProvinceId: right.provinceId,
            edgeType: "land",
            sharedBoundaryLengthKm: sharedLengthKm
          })
        );
      }
    }
  }

  return Object.freeze(edges);
}
