import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fileUrl = new URL('../data/countries.geojson', import.meta.url);
const collection = JSON.parse(await readFile(fileUrl, 'utf8'));

assert.equal(collection.type, 'FeatureCollection', 'Expected a GeoJSON FeatureCollection');
assert.ok(Array.isArray(collection.features), 'FeatureCollection.features must be an array');
assert.ok(collection.features.length >= 200, 'Expected a medium-scale world country dataset');

const ids = new Set();
let ringCount = 0;
let vertexCount = 0;

function validateRing(ring, featureId) {
  ringCount += 1;
  assert.ok(Array.isArray(ring) && ring.length >= 4, 'Invalid ring in ' + featureId);

  for (const point of ring) {
    vertexCount += 1;
    assert.ok(Array.isArray(point) && point.length >= 2, 'Invalid coordinate tuple in ' + featureId);
    const longitude = Number(point[0]);
    const latitude = Number(point[1]);
    assert.ok(Number.isFinite(longitude) && longitude >= -180.001 && longitude <= 180.001, 'Longitude out of range in ' + featureId);
    assert.ok(Number.isFinite(latitude) && latitude >= -90.001 && latitude <= 90.001, 'Latitude out of range in ' + featureId);
  }

  const first = ring[0];
  const last = ring[ring.length - 1];
  assert.ok(
    Math.abs(Number(first[0]) - Number(last[0])) < 1e-5 &&
    Math.abs(Number(first[1]) - Number(last[1])) < 1e-5,
    'Ring is not closed in ' + featureId
  );
}

function validatePolygon(polygon, featureId) {
  assert.ok(Array.isArray(polygon) && polygon.length > 0, 'Polygon has no rings in ' + featureId);
  polygon.forEach(ring => validateRing(ring, featureId));
}

for (const feature of collection.features) {
  assert.ok(feature && feature.type === 'Feature', 'Invalid GeoJSON feature');
  assert.ok(feature.properties && typeof feature.properties.id === 'string', 'Feature is missing a stable internal ID');
  assert.equal(feature.id, feature.properties.id, 'Feature ID and properties.id do not match');

  assert.ok(!ids.has(feature.properties.id), 'Duplicate country ID: ' + feature.properties.id);
  ids.add(feature.properties.id);

  const geometry = feature.geometry;
  assert.ok(geometry, 'Feature has no geometry: ' + feature.properties.id);

  if (geometry.type === 'Polygon') {
    validatePolygon(geometry.coordinates, feature.properties.id);
  } else if (geometry.type === 'MultiPolygon') {
    geometry.coordinates.forEach(polygon => validatePolygon(polygon, feature.properties.id));
  } else {
    assert.fail('Unsupported geometry type: ' + geometry.type);
  }
}

function normalizeNear(longitude, reference) {
  let value = longitude;
  while (value - reference > 180) value -= 360;
  while (value - reference < -180) value += 360;
  return value;
}

function pointInRing(longitude, latitude, ring) {
  const points = [];
  let previous = normalizeNear(Number(ring[0][0]), longitude);
  points.push([previous, Number(ring[0][1])]);

  for (let index = 1; index < ring.length; index += 1) {
    const next = normalizeNear(Number(ring[index][0]), previous);
    points.push([next, Number(ring[index][1])]);
    previous = next;
  }

  const center = points.reduce((sum, point) => sum + point[0], 0) / points.length;
  const shift = Math.round((longitude - center) / 360) * 360;
  let inside = false;

  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = points[i][0] + shift;
    const yi = points[i][1];
    const xj = points[j][0] + shift;
    const yj = points[j][1];
    if (((yi > latitude) !== (yj > latitude)) &&
        longitude < ((xj - xi) * (latitude - yi)) / ((yj - yi) || Number.EPSILON) + xi) {
      inside = !inside;
    }
  }

  return inside;
}

function pointInPolygon(longitude, latitude, polygon) {
  if (!pointInRing(longitude, latitude, polygon[0])) return false;
  return !polygon.slice(1).some(ring => pointInRing(longitude, latitude, ring));
}

function findFeature(longitude, latitude) {
  for (const feature of collection.features) {
    const geometry = feature.geometry;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    for (const polygon of polygons) {
      if (pointInPolygon(longitude, latitude, polygon)) return feature;
    }
  }
  return null;
}

const pointCases = [
  { label: 'Paris / France', longitude: 2.35, latitude: 48.86, expected: 'France' },
  { label: 'Berlin / Germany', longitude: 13.405, latitude: 52.52, expected: 'Germany' },
  { label: 'Tokyo / Japan', longitude: 139.69, latitude: 35.68, expected: 'Japan' },
  { label: 'Brasilia / Brazil', longitude: -47.88, latitude: -15.79, expected: 'Brazil' },
  { label: 'Fiji / date-line edge', longitude: 178, latitude: -18, expected: 'Fiji' },
  { label: 'Atlantic Ocean', longitude: -30, latitude: 0, expected: null }
];

for (const test of pointCases) {
  const feature = findFeature(test.longitude, test.latitude);
  const actual = feature ? feature.properties.name : null;
  assert.equal(actual, test.expected, 'Picking test failed: ' + test.label + ' (got ' + actual + ')');
}

process.stdout.write(
  'Map data valid: ' + collection.features.length + ' features, ' +
  ringCount + ' rings, ' + vertexCount + ' vertices; ' +
  pointCases.length + ' point-in-polygon tests passed.\n'
);
