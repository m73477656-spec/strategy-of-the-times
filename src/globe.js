import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const EARTH_RADIUS = 1;
const COUNTRY_SURFACE_RADIUS = 1.006;
const COUNTRY_BORDER_RADIUS = 1.012;
const COUNTRY_DATA_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';
const EARTH_TEXTURE_URL =
  'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/january/world.topo.bathy.200401.3x5400x2700.jpg';

const MIN_TRIANGLE_SUBDIVISIONS = 4;
const MAX_TRIANGLE_SUBDIVISIONS = 16;
const MAX_PIXEL_RATIO = 1.75;
const SELECTED_COLOR = 0xffd27a;
const BORDER_COLOR = 0xb9cbd8;

function getCountryName(properties, fallbackId) {
  return properties.ADMIN || properties.NAME_EN || properties.NAME || `Территория ${fallbackId}`;
}

function getCountryCode(properties, fallbackId) {
  const candidates = [properties.ADM0_A3, properties.ISO_A3, properties.SOV_A3];
  return candidates.find((value) => typeof value === 'string' && value.length === 3 && value !== '-99')
    || String(fallbackId ?? 'N/A');
}

function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function countryColor(id) {
  const hue = hashString(id) % 360;
  return new THREE.Color().setHSL(hue / 360, 0.43, 0.52);
}

function toSpherePoint(longitude, latitude, radius) {
  const lon = THREE.MathUtils.degToRad(longitude);
  const lat = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(latitude, -89.9999, 89.9999));
  const cosLat = Math.cos(lat);

  // The group is rotated by PI so longitude 0 faces the initial camera.
  return new THREE.Vector3(
    cosLat * Math.sin(lon),
    Math.sin(lat),
    -cosLat * Math.cos(lon),
  ).multiplyScalar(radius);
}

function unwrapRing(ring, referenceLongitude = null) {
  if (!Array.isArray(ring) || ring.length < 4) return [];

  const result = [];
  let previousLongitude = Number(ring[0][0]);
  if (!Number.isFinite(previousLongitude)) return [];

  let firstLongitude = previousLongitude;
  if (referenceLongitude !== null) {
    while (firstLongitude - referenceLongitude > 180) firstLongitude -= 360;
    while (firstLongitude - referenceLongitude < -180) firstLongitude += 360;
    previousLongitude = firstLongitude;
  }

  result.push([firstLongitude, Number(ring[0][1])]);

  for (let index = 1; index < ring.length; index += 1) {
    let longitude = Number(ring[index][0]);
    const latitude = Number(ring[index][1]);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;

    while (longitude - previousLongitude > 180) longitude -= 360;
    while (longitude - previousLongitude < -180) longitude += 360;

    result.push([longitude, latitude]);
    previousLongitude = longitude;
  }

  return result;
}

function appendRingToPath(path, ring) {
  if (ring.length < 4) return false;

  const last = ring.length - 1;
  const closesRing = Math.abs(ring[0][0] - ring[last][0]) < 1e-8
    && Math.abs(ring[0][1] - ring[last][1]) < 1e-8;
  const end = closesRing ? last : ring.length;

  if (end < 3) return false;
  path.moveTo(ring[0][0], ring[0][1]);

  for (let index = 1; index < end; index += 1) {
    path.lineTo(ring[index][0], ring[index][1]);
  }

  path.closePath();
  return true;
}

function makePolygonShape(rings) {
  if (!Array.isArray(rings) || rings.length === 0) return null;

  const outer = unwrapRing(rings[0]);
  if (outer.length < 4) return null;

  const shape = new THREE.Shape();
  if (!appendRingToPath(shape, outer)) return null;

  const outerCenter = outer.reduce((sum, point) => sum + point[0], 0) / outer.length;

  for (let index = 1; index < rings.length; index += 1) {
    const hole = unwrapRing(rings[index], outerCenter);
    if (hole.length < 4) continue;

    const path = new THREE.Path();
    if (appendRingToPath(path, hole)) shape.holes.push(path);
  }

  return shape;
}

function subdivideToSphere(shapeGeometry) {
  const sourcePositions = shapeGeometry.getAttribute('position');
  const sourceIndices = shapeGeometry.index
    ? shapeGeometry.index.array
    : Array.from({ length: sourcePositions.count }, (_, index) => index);

  const positions = [];
  const indices = [];
  for (let triangle = 0; triangle < sourceIndices.length; triangle += 3) {
    const aIndex = sourceIndices[triangle];
    const bIndex = sourceIndices[triangle + 1];
    const cIndex = sourceIndices[triangle + 2];

    const a = [sourcePositions.getX(aIndex), sourcePositions.getY(aIndex)];
    const b = [sourcePositions.getX(bIndex), sourcePositions.getY(bIndex)];
    const c = [sourcePositions.getX(cIndex), sourcePositions.getY(cIndex)];
    const triangleSpan = Math.max(
      Math.abs(a[0] - b[0]), Math.abs(a[0] - c[0]), Math.abs(b[0] - c[0]),
      Math.abs(a[1] - b[1]), Math.abs(a[1] - c[1]), Math.abs(b[1] - c[1]),
    );
    const steps = THREE.MathUtils.clamp(
      Math.ceil(triangleSpan / 4),
      MIN_TRIANGLE_SUBDIVISIONS,
      MAX_TRIANGLE_SUBDIVISIONS,
    );

    const grid = [];
    for (let row = 0; row <= steps; row += 1) {
      grid[row] = [];
      for (let column = 0; column <= steps - row; column += 1) {
        const weightB = row / steps;
        const weightC = column / steps;
        const weightA = 1 - weightB - weightC;
        const longitude = a[0] * weightA + b[0] * weightB + c[0] * weightC;
        const latitude = a[1] * weightA + b[1] * weightB + c[1] * weightC;
        const point = toSpherePoint(longitude, latitude, COUNTRY_SURFACE_RADIUS);

        grid[row][column] = positions.length / 3;
        positions.push(point.x, point.y, point.z);
      }
    }

    for (let row = 0; row < steps; row += 1) {
      for (let column = 0; column < steps - row; column += 1) {
        const a = grid[row][column];
        const b = grid[row + 1][column];
        const c = grid[row][column + 1];
        indices.push(a, b, c);

        if (column < steps - row - 1) {
          const d = grid[row + 1][column + 1];
          indices.push(b, d, c);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  shapeGeometry.dispose();
  return geometry;
}

function createCountrySurface(rings, material, countryId) {
  const shape = makePolygonShape(rings);
  if (!shape) return null;

  try {
    const flatGeometry = new THREE.ShapeGeometry(shape);
    const geometry = subdivideToSphere(flatGeometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.countryId = countryId;
    mesh.renderOrder = 2;
    return mesh;
  } catch (error) {
    console.warn(`Could not triangulate country polygon: ${countryId}`, error);
    return null;
  }
}

function appendBorderSegments(ring, target) {
  const points = unwrapRing(ring);
  if (points.length < 4) return;

  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const span = Math.max(Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1]));
    const steps = Math.max(1, Math.ceil(span / 2.5));

    let previous = toSpherePoint(start[0], start[1], COUNTRY_BORDER_RADIUS);
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const longitude = THREE.MathUtils.lerp(start[0], end[0], t);
      const latitude = THREE.MathUtils.lerp(start[1], end[1], t);
      const next = toSpherePoint(longitude, latitude, COUNTRY_BORDER_RADIUS);

      target.push(previous.x, previous.y, previous.z, next.x, next.y, next.z);
      previous = next;
    }
  }
}

function createCountryBorders(geometry, color = BORDER_COLOR, opacity = 0.72) {
  const positions = [];
  const polygons = geometry.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : [];

  for (const polygon of polygons) {
    for (const ring of polygon) appendBorderSegments(ring, positions);
  }

  if (positions.length === 0) return null;

  const borderGeometry = new THREE.BufferGeometry();
  borderGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });

  const lines = new THREE.LineSegments(borderGeometry, material);
  lines.renderOrder = 3;
  return lines;
}

function getPolygons(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function readCountry(feature) {
  const properties = feature.properties || {};
  const fallbackId = feature.id ?? properties.ADM0_A3 ?? properties.ISO_A3 ?? properties.ADMIN;
  const id = String(fallbackId || getCountryName(properties, 'unknown'));
  const name = getCountryName(properties, id);

  return {
    id,
    name,
    formalName: properties.FORMAL_EN || properties.SOVEREIGNT || '',
    code: getCountryCode(properties, fallbackId),
    region: properties.CONTINENT || properties.REGION_UN || '',
    population: Number(properties.POP_EST) || 0,
    area: Number(properties.AREA) || 0,
    color: `#${countryColor(id).getHexString()}`,
  };
}

function loadEarthTexture(renderer, material) {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  return loader.loadAsync(EARTH_TEXTURE_URL).then((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    material.map = texture;
    material.color.set(0xffffff);
    material.needsUpdate = true;
    return true;
  }).catch((error) => {
    console.warn('NASA Earth texture could not be loaded; using fallback material.', error);
    material.color.set(0x24465a);
    material.needsUpdate = true;
    return false;
  });
}

function updateCountrySelection(countryGroups, selectedId) {
  for (const [countryId, group] of countryGroups) {
    const selected = countryId === selectedId;

    for (const child of group.children) {
      if (child.userData.kind === 'country-surface') {
        child.material.opacity = selected ? 0.58 : 0.28;
        child.material.color.set(selected ? 0xffd27a : child.userData.baseColor);
      } else if (child.userData.kind === 'country-border') {
        child.material.color.set(selected ? SELECTED_COLOR : BORDER_COLOR);
        child.material.opacity = selected ? 1 : 0.72;
      }
    }
  }
}

export function createGlobe({
  container,
  onStatus = () => {},
  onCountrySelected = () => {},
  onCountriesLoaded = () => {},
  onError = () => {},
}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x08111d);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0, 3.25);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.domElement.setAttribute('aria-label', 'Интерактивный глобус Земли');
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minDistance = 1.45;
  controls.maxDistance = 5.2;
  controls.rotateSpeed = 0.52;
  controls.zoomSpeed = 0.75;
  controls.target.set(0, 0, 0);
  controls.update();

  const earthGroup = new THREE.Group();
  earthGroup.rotation.y = Math.PI;
  scene.add(earthGroup);

  const ambientLight = new THREE.AmbientLight(0xffffff, 1.15);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 1.7);
  sunLight.position.set(-4, 2.5, 5);
  scene.add(sunLight);

  const earthGeometry = new THREE.SphereGeometry(EARTH_RADIUS, 96, 64);
  const earthMaterial = new THREE.MeshStandardMaterial({
    color: 0x24465a,
    roughness: 1,
    metalness: 0,
  });
  const earth = new THREE.Mesh(earthGeometry, earthMaterial);
  earthGroup.add(earth);

  const atmosphereGeometry = new THREE.SphereGeometry(1.035, 64, 48);
  const atmosphereMaterial = new THREE.MeshBasicMaterial({
    color: 0x4c9bd0,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const atmosphere = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
  atmosphere.renderOrder = 4;
  earthGroup.add(atmosphere);

  const countryRoot = new THREE.Group();
  earthGroup.add(countryRoot);

  const countryGroups = new Map();
  const countryMeshes = [];
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let selectedCountryId = null;
  let disposed = false;
  let animationFrame = 0;
  let pointerDown = null;

  function selectAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const intersections = raycaster.intersectObjects(countryMeshes, false);
    if (intersections.length === 0) return;

    const countryId = intersections[0].object.userData.countryId;
    const group = countryGroups.get(countryId);
    if (!group) return;

    selectedCountryId = countryId;
    updateCountrySelection(countryGroups, selectedCountryId);
    onCountrySelected(group.userData.country);
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    pointerDown = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  }

  function onPointerUp(event) {
    if (!pointerDown || pointerDown.pointerId !== event.pointerId) return;

    const distance = Math.hypot(
      event.clientX - pointerDown.x,
      event.clientY - pointerDown.y,
    );
    pointerDown = null;

    if (distance < 5) selectAt(event.clientX, event.clientY);
  }

  function onPointerCancel() {
    pointerDown = null;
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerCancel);

  function resize() {
    if (disposed) return;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setSize(width, height);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  function animate() {
    if (disposed) return;
    animationFrame = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

  animate();

  async function loadCountries() {
    onStatus('Загрузка границ государств…');
    const response = await fetch(COUNTRY_DATA_URL, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Natural Earth request failed: HTTP ${response.status}`);
    }

    const collection = await response.json();
    if (!collection || collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      throw new Error('Natural Earth returned an invalid GeoJSON FeatureCollection.');
    }

    let loadedCount = 0;
    for (const feature of collection.features) {
      if (!feature?.geometry || !['Polygon', 'MultiPolygon'].includes(feature.geometry.type)) continue;

      const country = readCountry(feature);
      const group = new THREE.Group();
      group.userData.country = country;

      const baseColor = countryColor(country.id);
      const surfaceMaterial = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      for (const polygon of getPolygons(feature.geometry)) {
        const mesh = createCountrySurface(polygon, surfaceMaterial.clone(), country.id);
        if (!mesh) continue;
        mesh.userData.kind = 'country-surface';
        mesh.userData.baseColor = baseColor;
        group.add(mesh);
        countryMeshes.push(mesh);
      }

      const borders = createCountryBorders(feature.geometry);
      if (borders) {
        borders.userData.kind = 'country-border';
        group.add(borders);
      }

      if (group.children.length === 0) continue;
      countryGroups.set(country.id, group);
      countryRoot.add(group);
      loadedCount += 1;
    }

    if (loadedCount === 0) {
      throw new Error('No country polygons could be rendered from Natural Earth.');
    }

    onCountriesLoaded(loadedCount);
    onStatus('Карта готова');
  }

  Promise.all([
    loadEarthTexture(renderer, earthMaterial),
    loadCountries(),
  ]).catch((error) => {
    if (!disposed) onError(error);
  });

  return {
    resetView() {
      controls.reset();
      camera.position.set(0, 0, 3.25);
      controls.target.set(0, 0, 0);
      controls.update();
    },

    zoomBy(factor) {
      if (!Number.isFinite(factor) || factor <= 0) return;
      const direction = camera.position.clone().sub(controls.target);
      const nextDistance = THREE.MathUtils.clamp(
        direction.length() * factor,
        controls.minDistance,
        controls.maxDistance,
      );
      camera.position.copy(controls.target).add(direction.normalize().multiplyScalar(nextDistance));
      controls.update();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      controls.dispose();

      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            for (const value of Object.values(material)) {
              if (value && value.isTexture) value.dispose();
            }
            material.dispose();
          }
        }
      });

      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
