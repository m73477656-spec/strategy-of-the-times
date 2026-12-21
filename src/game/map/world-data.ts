export interface GeoPosition {
  readonly 0: number;
  readonly 1: number;
}

export interface WorldFeature {
  readonly type: "Feature";
  readonly properties: {
    readonly iso_a3?: string;
    readonly name_en?: string;
    readonly name_ru?: string;
    readonly region?: string;
    readonly subregion?: string;
  };
  readonly geometry: {
    readonly type: "Polygon" | "MultiPolygon";
    readonly coordinates: unknown;
  };
}

export interface WorldFeatureCollection {
  readonly type: "FeatureCollection";
  readonly features: readonly WorldFeature[];
}

const WORLD_DATA_URL =
  "https://raw.githubusercontent.com/m73477656-spec/strategy-of-the-times/5dc7497f54258ee634840057aa29f98920d20ee7/data/countries.geojson";

export async function loadWorldFeatures(signal?: AbortSignal): Promise<WorldFeatureCollection> {
  const response = await fetch(WORLD_DATA_URL, { signal, cache: "force-cache" });
  if (!response.ok) {
    throw new Error(`World geometry request failed: HTTP ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (
    typeof payload !== "object"
    || payload === null
    || !("type" in payload)
    || payload.type !== "FeatureCollection"
    || !("features" in payload)
    || !Array.isArray(payload.features)
  ) {
    throw new TypeError("World geometry payload is not a valid FeatureCollection.");
  }

  return payload as WorldFeatureCollection;
}

export function getFeaturePolygons(feature: WorldFeature): number[][][][] {
  const coordinates = feature.geometry.coordinates as number[][][][] | number[][][];
  return feature.geometry.type === "Polygon"
    ? [coordinates as number[][][]]
    : coordinates as number[][][][];
}

export function findFeatureAt(
  latitude: number,
  longitude: number,
  features: readonly WorldFeature[]
): WorldFeature | undefined {
  const normalizeLongitude = (value: number) => {
    let normalized = value;
    while (normalized - longitude > 180) normalized -= 360;
    while (normalized - longitude < -180) normalized += 360;
    return normalized;
  };

  const inRing = (ring: number[][]): boolean => {
    let inside = false;
    for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
      const current = ring[index];
      const prior = ring[previous];
      if (!current || !prior) continue;
      const x1 = normalizeLongitude(current[0] ?? 0);
      const x2 = normalizeLongitude(prior[0] ?? 0);
      const y1 = current[1] ?? 0;
      const y2 = prior[1] ?? 0;
      const intersects = ((y1 > latitude) !== (y2 > latitude))
        && (longitude < ((x2 - x1) * (latitude - y1)) / ((y2 - y1) || Number.EPSILON) + x1);
      if (intersects) inside = !inside;
    }
    return inside;
  };

  for (const feature of features) {
    const polygons = getFeaturePolygons(feature);
    for (const polygon of polygons) {
      const outer = polygon[0];
      if (!outer || !inRing(outer)) continue;
      const inHole = polygon.slice(1).some((ring) => inRing(ring));
      if (!inHole) return feature;
    }
  }

  return undefined;
}
