import { Vector3 } from 'three';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function lonLatToSphere(longitude, latitude, radius = 1) {
  const phi = (longitude + 180) * DEG;
  const theta = (90 - latitude) * DEG;
  const sinTheta = Math.sin(theta);
  return new Vector3(
    -radius * sinTheta * Math.cos(phi),
    radius * Math.cos(theta),
    radius * sinTheta * Math.sin(phi)
  );
}

export function sphereToLonLat(point, radius = 1) {
  const normalizedY = Math.max(-1, Math.min(1, point.y / radius));
  const latitude = Math.asin(normalizedY) * RAD;
  let longitude = Math.atan2(point.z, -point.x) * RAD - 180;
  while (longitude < -180) longitude += 360;
  while (longitude > 180) longitude -= 360;
  return { longitude, latitude };
}

function nearestLongitude(longitude, reference) {
  let result = longitude;
  while (result - reference > 180) result -= 360;
  while (result - reference < -180) result += 360;
  return result;
}

function pointInRing(longitude, latitude, ring) {
  if (!Array.isArray(ring) || ring.length < 4) return false;

  const points = [];
  let previous = nearestLongitude(Number(ring[0][0]), longitude);
  points.push([previous, Number(ring[0][1])]);

  for (let index = 1; index < ring.length; index += 1) {
    const point = ring[index];
    const current = nearestLongitude(Number(point[0]), previous);
    points.push([current, Number(point[1])]);
    previous = current;
  }

  const center = points.reduce((sum, point) => sum + point[0], 0) / points.length;
  const shift = Math.round((longitude - center) / 360) * 360;
  const x = longitude;
  const y = latitude;
  let inside = false;

  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = points[i][0] + shift;
    const yi = points[i][1];
    const xj = points[j][0] + shift;
    const yj = points[j][1];
    const crosses = ((yi > y) !== (yj > y)) &&
      (x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi);
    if (crosses) inside = !inside;
  }

  return inside;
}

function pointInPolygon(longitude, latitude, polygon) {
  if (!polygon || polygon.length === 0 || !pointInRing(longitude, latitude, polygon[0])) {
    return false;
  }
  for (let i = 1; i < polygon.length; i += 1) {
    if (pointInRing(longitude, latitude, polygon[i])) return false;
  }
  return true;
}

export function findCountryAt(longitude, latitude, features) {
  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry) continue;

    if (geometry.type === 'Polygon') {
      if (pointInPolygon(longitude, latitude, geometry.coordinates)) return feature;
    } else if (geometry.type === 'MultiPolygon') {
      for (const polygon of geometry.coordinates) {
        if (pointInPolygon(longitude, latitude, polygon)) return feature;
      }
    }
  }
  return null;
}

export function getCountryCenter(feature) {
  const properties = feature && feature.properties ? feature.properties : {};
  const longitude = Number(properties.label_x);
  const latitude = Number(properties.label_y);
  return {
    longitude: Number.isFinite(longitude) ? longitude : 0,
    latitude: Number.isFinite(latitude) ? latitude : 0
  };
}
