export type Position = readonly [longitude: number, latitude: number];

export interface PolygonGeometry {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly Position[])[];
}

export interface MultiPolygonGeometry {
  readonly type: "MultiPolygon";
  readonly coordinates: readonly (readonly (readonly Position[])[])[];
}

export type GeoGeometry = PolygonGeometry | MultiPolygonGeometry;

export interface GeometryValidationError {
  readonly code:
    | "invalid-geometry-type"
    | "invalid-coordinate"
    | "longitude-out-of-range"
    | "latitude-out-of-range"
    | "ring-too-short"
    | "ring-not-closed"
    | "ring-zero-area"
    | "ring-self-intersection"
    | "hole-outside-shell"
    | "polygon-has-no-shell"
    | "multipolygon-has-no-components";
  readonly path: string;
  readonly message: string;
}

export interface GeometryValidationResult {
  readonly valid: boolean;
  readonly errors: readonly GeometryValidationError[];
}

export interface GeometryFeature {
  readonly id: string;
  readonly parentId?: string | null;
  readonly geometry: GeoGeometry;
}

export interface FeatureIdValidationError {
  readonly code:
    | "missing-feature-id"
    | "duplicate-feature-id"
    | "orphan-parent-reference";
  readonly featureId?: string;
  readonly path: string;
}

export interface FeatureIdValidationResult {
  readonly valid: boolean;
  readonly errors: readonly FeatureIdValidationError[];
}

class GeometryDataError extends Error {
  readonly code: GeometryValidationError["code"];
  readonly path: string;

  constructor(
    code: GeometryValidationError["code"],
    path: string,
    message: string
  ) {
    super(message);
    this.name = "GeometryDataError";
    this.code = code;
    this.path = path;
  }
}

class GeometryDataTypeError extends TypeError {
  readonly code: GeometryValidationError["code"];
  readonly path: string;

  constructor(
    code: GeometryValidationError["code"],
    path: string,
    message: string
  ) {
    super(message);
    this.name = "GeometryDataTypeError";
    this.code = code;
    this.path = path;
  }
}

class GeometryDataRangeError extends RangeError {
  readonly code: GeometryValidationError["code"];
  readonly path: string;

  constructor(
    code: GeometryValidationError["code"],
    path: string,
    message: string
  ) {
    super(message);
    this.name = "GeometryDataRangeError";
    this.code = code;
    this.path = path;
  }
}

function isGeometryDataError(
  error: unknown
): error is GeometryDataError | GeometryDataTypeError | GeometryDataRangeError {
  return (
    error instanceof GeometryDataError ||
    error instanceof GeometryDataTypeError ||
    error instanceof GeometryDataRangeError
  );
}

const COORDINATE_EPSILON = 1e-10;
const GEOMETRY_EPSILON = 1e-12;
const EARTH_MEAN_RADIUS_METRES = 6_371_008.8;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizePosition(value: unknown, path: string): Position {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    typeof value[0] !== "number" ||
    typeof value[1] !== "number" ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  ) {
    throw new GeometryDataTypeError(
      "invalid-coordinate",
      path,
      "A position must contain finite numeric longitude and latitude values."
    );
  }

  const longitude: number = value[0];
  const latitude: number = value[1];

  if (longitude < -180 || longitude > 180) {
    throw new GeometryDataRangeError(
      "longitude-out-of-range",
      path,
      "Longitude must be within the WGS84 range [-180, 180]."
    );
  }

  if (latitude < -90 || latitude > 90) {
    throw new GeometryDataRangeError(
      "latitude-out-of-range",
      path,
      "Latitude must be within the WGS84 range [-90, 90]."
    );
  }

  // The canonical interval is [-180, 180). The +180 meridian is represented
  // as -180 without changing the location on the globe.
  const normalizedLongitude =
    Math.abs(longitude - 180) <= COORDINATE_EPSILON ? -180 : longitude;

  return Object.freeze([normalizedLongitude, latitude] as const);
}

function normalizeRing(value: unknown, path: string): readonly Position[] {
  if (!Array.isArray(value)) {
    throw new GeometryDataError(
      "invalid-coordinate",
      path,
      "A polygon ring must be an array of positions."
    );
  }

  const positions = value.map((position, index) =>
    normalizePosition(position, `${path}[${index}]`)
  );

  return Object.freeze(positions);
}

/**
 * Normalizes GeoJSON WGS84 longitude/latitude coordinates without changing
 * polygon/ring ordering. Ring topology is evaluated by validateGeometry.
 */
export function normalizeGeometry(value: unknown): GeoGeometry {
  if (!isRecord(value)) {
    throw new TypeError("Geometry must be a GeoJSON geometry object.");
  }

  if (value.type === "Polygon") {
    if (!Array.isArray(value.coordinates) || value.coordinates.length === 0) {
      throw new GeometryDataError(
        "polygon-has-no-shell",
        "coordinates",
        "Polygon must contain an exterior ring."
      );
    }

    return Object.freeze({
      type: "Polygon" as const,
      coordinates: Object.freeze(
        value.coordinates.map((ring, index) =>
          normalizeRing(ring, `coordinates[${index}]`)
        )
      )
    });
  }

  if (value.type === "MultiPolygon") {
    if (!Array.isArray(value.coordinates) || value.coordinates.length === 0) {
      throw new GeometryDataError(
        "multipolygon-has-no-components",
        "coordinates",
        "MultiPolygon must contain at least one polygon component."
      );
    }

    const polygons = value.coordinates.map((polygon, polygonIndex) => {
      if (!Array.isArray(polygon) || polygon.length === 0) {
        throw new GeometryDataError(
          "polygon-has-no-shell",
          `coordinates[${polygonIndex}]`,
          "Each MultiPolygon component must contain an exterior ring."
        );
      }

      return Object.freeze(
        polygon.map((ring, ringIndex) =>
          normalizeRing(
            ring,
            `coordinates[${polygonIndex}][${ringIndex}]`
          )
        )
      );
    });

    return Object.freeze({
      type: "MultiPolygon" as const,
      coordinates: Object.freeze(polygons)
    });
  }

  throw new GeometryDataError(
    "invalid-geometry-type",
    "type",
    "Only Polygon and MultiPolygon geometries are supported."
  );
}

interface XY {
  readonly x: number;
  readonly y: number;
}

function unwrapRing(ring: readonly Position[]): readonly XY[] {
  if (ring.length === 0) {
    return [];
  }

  const result: XY[] = [];
  let previousLongitude = ring[0][0];
  result.push({ x: previousLongitude, y: ring[0][1] });

  for (let index = 1; index < ring.length; index += 1) {
    const [longitude, latitude] = ring[index];
    let unwrappedLongitude = longitude;

    while (unwrappedLongitude - previousLongitude > 180) {
      unwrappedLongitude -= 360;
    }
    while (unwrappedLongitude - previousLongitude < -180) {
      unwrappedLongitude += 360;
    }

    result.push({ x: unwrappedLongitude, y: latitude });
    previousLongitude = unwrappedLongitude;
  }

  return result;
}

function sameGeographicPosition(
  left: Position,
  right: Position
): boolean {
  return (
    Math.abs(left[0] - right[0]) <= COORDINATE_EPSILON &&
    Math.abs(left[1] - right[1]) <= COORDINATE_EPSILON
  );
}

function cross(a: XY, b: XY, c: XY): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointOnSegment(point: XY, start: XY, end: XY): boolean {
  return (
    Math.abs(cross(start, end, point)) <= GEOMETRY_EPSILON &&
    point.x >= Math.min(start.x, end.x) - GEOMETRY_EPSILON &&
    point.x <= Math.max(start.x, end.x) + GEOMETRY_EPSILON &&
    point.y >= Math.min(start.y, end.y) - GEOMETRY_EPSILON &&
    point.y <= Math.max(start.y, end.y) + GEOMETRY_EPSILON
  );
}

function segmentsIntersect(a: XY, b: XY, c: XY, d: XY): boolean {
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);

  const properIntersection =
    ((abC > GEOMETRY_EPSILON && abD < -GEOMETRY_EPSILON) ||
      (abC < -GEOMETRY_EPSILON && abD > GEOMETRY_EPSILON)) &&
    ((cdA > GEOMETRY_EPSILON && cdB < -GEOMETRY_EPSILON) ||
      (cdA < -GEOMETRY_EPSILON && cdB > GEOMETRY_EPSILON));

  if (properIntersection) {
    return true;
  }

  return (
    pointOnSegment(c, a, b) ||
    pointOnSegment(d, a, b) ||
    pointOnSegment(a, c, d) ||
    pointOnSegment(b, c, d)
  );
}

function sphericalRingAreaSquareMetres(ring: readonly XY[]): number {
  // Spherical excess area approximation. Unlike planar shoelace area, this
  // remains non-zero for a ring that winds around a pole at near-constant
  // latitude. Longitudes are unwrapped first so dateline crossings are short.
  let accumulator = 0;

  for (let index = 0; index < ring.length - 1; index += 1) {
    const current = ring[index];
    const next = ring[index + 1];
    const deltaLongitude = ((next.x - current.x) * Math.PI) / 180;
    const currentLatitude = (current.y * Math.PI) / 180;
    const nextLatitude = (next.y * Math.PI) / 180;

    accumulator +=
      deltaLongitude *
      (2 + Math.sin(currentLatitude) + Math.sin(nextLatitude));
  }

  return Math.abs(accumulator * EARTH_MEAN_RADIUS_METRES ** 2 / 2);
}

function hasSelfIntersection(ring: readonly XY[]): boolean {
  const segmentCount = ring.length - 1;

  for (let first = 0; first < segmentCount; first += 1) {
    for (let second = first + 1; second < segmentCount; second += 1) {
      // Adjacent segments share a legitimate endpoint. On a polar winding,
      // the first and final segments also meet at the same meridian modulo 360.
      if (
        second === first + 1 ||
        (first === 0 && second === segmentCount - 1)
      ) {
        continue;
      }

      if (
        segmentsIntersect(
          ring[first],
          ring[first + 1],
          ring[second],
          ring[second + 1]
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

function alignRingToReference(
  ring: readonly XY[],
  reference: readonly XY[]
): readonly XY[] {
  if (ring.length === 0 || reference.length === 0) {
    return ring;
  }

  const average = (points: readonly XY[]): number =>
    points.reduce((sum, point) => sum + point.x, 0) / points.length;

  const shift = Math.round((average(reference) - average(ring)) / 360) * 360;
  return ring.map((point) => ({ x: point.x + shift, y: point.y }));
}

function pointInRing(point: XY, ring: readonly XY[]): boolean {
  let inside = false;

  for (
    let currentIndex = 0, previousIndex = ring.length - 1;
    currentIndex < ring.length;
    previousIndex = currentIndex++
  ) {
    const current = ring[currentIndex];
    const previous = ring[previousIndex];

    if (pointOnSegment(point, previous, current)) {
      return true;
    }

    const intersects =
      (current.y > point.y) !== (previous.y > point.y) &&
      point.x <
        ((previous.x - current.x) * (point.y - current.y)) /
          (previous.y - current.y) +
          current.x;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

function validateRing(
  ring: readonly Position[],
  path: string
): GeometryValidationError[] {
  const errors: GeometryValidationError[] = [];
  if (ring.length < 4) {
    errors.push({
      code: "ring-too-short",
      path,
      message: "A linear ring must contain at least four positions including closure."
    });
    return errors;
  }

  if (!sameGeographicPosition(ring[0], ring[ring.length - 1])) {
    errors.push({
      code: "ring-not-closed",
      path,
      message: "A linear ring must end at its first geographic position."
    });
    return errors;
  }

  const unwrapped = unwrapRing(ring);
  const distinct = new Set(
    unwrapped.slice(0, -1).map((point) => `${point.x},${point.y}`)
  );

  if (distinct.size < 3) {
    errors.push({
      code: "ring-too-short",
      path,
      message: "A linear ring must contain at least three distinct positions."
    });
    return errors;
  }

  if (sphericalRingAreaSquareMetres(unwrapped) <= 1e-4) {
    errors.push({
      code: "ring-zero-area",
      path,
      message: "A linear ring must enclose non-zero spherical area."
    });
  }

  if (hasSelfIntersection(unwrapped)) {
    errors.push({
      code: "ring-self-intersection",
      path,
      message: "A linear ring contains a non-adjacent segment intersection."
    });
  }

  return errors;
}

function validatePolygonRings(
  rings: readonly (readonly Position[])[],
  path: string
): GeometryValidationError[] {
  const errors: GeometryValidationError[] = [];
  if (rings.length === 0) {
    return [{
      code: "polygon-has-no-shell",
      path,
      message: "Polygon must contain an exterior ring."
    }];
  }

  for (let ringIndex = 0; ringIndex < rings.length; ringIndex += 1) {
    errors.push(...validateRing(rings[ringIndex], `${path}[${ringIndex}]`));
  }

  if (errors.length > 0) {
    return errors;
  }

  const shell = unwrapRing(rings[0]);
  for (let holeIndex = 1; holeIndex < rings.length; holeIndex += 1) {
    const hole = alignRingToReference(unwrapRing(rings[holeIndex]), shell);
    if (!hole.length || !pointInRing(hole[0], shell)) {
      errors.push({
        code: "hole-outside-shell",
        path: `${path}[${holeIndex}]`,
        message: "A polygon interior ring must be inside its exterior shell."
      });
    }
  }

  return errors;
}

/** Validates ring topology using shortest-longitude unwrapping at the dateline. */
export function validateGeometry(value: unknown): GeometryValidationResult {
  let geometry: GeoGeometry;

  try {
    geometry = normalizeGeometry(value);
  } catch (error) {
    if (isGeometryDataError(error)) {
      return Object.freeze({
        valid: false,
        errors: Object.freeze([{
          code: error.code as GeometryValidationError["code"],
          path: error.path,
          message: error.message
        } satisfies GeometryValidationError])
      });
    }

    return Object.freeze({
      valid: false,
      errors: Object.freeze([{
        code: "invalid-geometry-type",
        path: "",
        message: error instanceof Error ? error.message : String(error)
      } satisfies GeometryValidationError])
    });
  }

  const errors: GeometryValidationError[] = [];
  if (geometry.type === "Polygon") {
    errors.push(...validatePolygonRings(geometry.coordinates, "coordinates"));
  } else {
    for (let polygonIndex = 0; polygonIndex < geometry.coordinates.length; polygonIndex += 1) {
      errors.push(
        ...validatePolygonRings(
          geometry.coordinates[polygonIndex],
          `coordinates[${polygonIndex}]`
        )
      );
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
}

export function validateFeatureIdReferences(
  features: readonly GeometryFeature[],
  knownParentIds: ReadonlySet<string>
): FeatureIdValidationResult {
  const errors: FeatureIdValidationError[] = [];
  const seenIds = new Set<string>();

  for (let index = 0; index < features.length; index += 1) {
    const feature = features[index];
    const path = `features[${index}]`;

    if (typeof feature.id !== "string" || feature.id.trim().length === 0) {
      errors.push({
        code: "missing-feature-id",
        path
      });
      continue;
    }

    if (seenIds.has(feature.id)) {
      errors.push({
        code: "duplicate-feature-id",
        featureId: feature.id,
        path
      });
    }
    seenIds.add(feature.id);

    if (
      feature.parentId !== undefined &&
      feature.parentId !== null &&
      !knownParentIds.has(feature.parentId)
    ) {
      errors.push({
        code: "orphan-parent-reference",
        featureId: feature.id,
        path
      });
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
}
