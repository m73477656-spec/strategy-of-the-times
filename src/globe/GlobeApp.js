import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { findCountryAt, getCountryCenter, sphereToLonLat } from './geo.js';

const EARTH_TEXTURE_URL = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a002900/a002915/bluemarble-2048.png';
const OVERLAY_WIDTH = 4096;
const OVERLAY_HEIGHT = 2048;

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function countryColor(feature) {
  const id = feature.properties.id || feature.id || feature.properties.name;
  const hue = hashString(id) % 360;
  return 'hsl(' + hue + ' 64% 61%)';
}

function rgbaFromHsl(hsl, alpha) {
  return hsl.replace('hsl(', 'hsla(').replace(')', ' / ' + alpha + ')');
}

function unwrapRing(ring, referenceLongitude = null) {
  if (!Array.isArray(ring) || ring.length < 2) return [];
  const result = [];
  let previous = Number(ring[0][0]);

  if (referenceLongitude !== null) {
    while (previous - referenceLongitude > 180) previous -= 360;
    while (previous - referenceLongitude < -180) previous += 360;
  }

  result.push([previous, Number(ring[0][1])]);
  for (let i = 1; i < ring.length; i += 1) {
    let longitude = Number(ring[i][0]);
    while (longitude - previous > 180) longitude -= 360;
    while (longitude - previous < -180) longitude += 360;
    result.push([longitude, Number(ring[i][1])]);
    previous = longitude;
  }
  return result;
}

function ringCenter(ring) {
  return ring.reduce((sum, point) => sum + point[0], 0) / Math.max(1, ring.length);
}

function projectLongitude(longitude) {
  return ((longitude + 180) / 360) * OVERLAY_WIDTH;
}

function projectLatitude(latitude) {
  return ((90 - latitude) / 180) * OVERLAY_HEIGHT;
}

function drawPolygon(ctx, polygon, fillStyle, strokeStyle, lineWidth) {
  if (!polygon || polygon.length === 0) return;
  const outer = unwrapRing(polygon[0]);
  if (outer.length < 4) return;
  const outerCenter = ringCenter(outer);
  const rings = [outer];

  for (let i = 1; i < polygon.length; i += 1) {
    const inner = unwrapRing(polygon[i], outerCenter);
    if (inner.length >= 4) {
      const shift = Math.round((outerCenter - ringCenter(inner)) / 360) * 360;
      rings.push(inner.map(point => [point[0] + shift, point[1]]));
    }
  }

  for (const wrap of [-360, 0, 360]) {
    ctx.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 1) {
        const x = projectLongitude(ring[i][0] + wrap);
        const y = projectLatitude(ring[i][1]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fillStyle = fillStyle;
    ctx.fill('evenodd');
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }
}

function featurePolygons(feature) {
  if (!feature.geometry) return [];
  if (feature.geometry.type === 'Polygon') return [feature.geometry.coordinates];
  if (feature.geometry.type === 'MultiPolygon') return feature.geometry.coordinates;
  return [];
}

function makeFallbackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#b8c2c0');
  gradient.addColorStop(0.5, '#567c68');
  gradient.addColorStop(1, '#d6d5c6');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0c3851';
  ctx.fillRect(0, canvas.height * 0.34, canvas.width, canvas.height * 0.32);
  ctx.fillStyle = 'rgba(207, 204, 174, .52)';
  const blobs = [
    [0.17, 0.36, 0.08, 0.15], [0.28, 0.56, 0.05, 0.18],
    [0.51, 0.38, 0.12, 0.13], [0.66, 0.46, 0.06, 0.17],
    [0.78, 0.65, 0.07, 0.12], [0.88, 0.38, 0.08, 0.13]
  ];
  for (const blob of blobs) {
    ctx.beginPath();
    ctx.ellipse(blob[0] * canvas.width, blob[1] * canvas.height, blob[2] * canvas.width, blob[3] * canvas.height, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

export class GlobeApp {
  constructor() {
    this.mount = document.getElementById('globe-mount');
    this.features = [];
    this.selectedFeature = null;
    this.showTerrain = true;
    this.showCountries = true;
    this.showBorders = true;
    this.destroyed = false;
    this.pointerOrigin = null;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d18);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    this.camera.position.set(0, 0, 3.75);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(this.mount.clientWidth, this.mount.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.setAttribute('aria-label', 'Глобус: вращайте мышью, масштабируйте колёсиком, выбирайте страны кликом');
    this.mount.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.58;
    this.controls.maxDistance = 6.2;
    this.controls.rotateSpeed = 0.46;
    this.controls.zoomSpeed = 0.72;

    this.earthGroup = new THREE.Group();
    this.earthGroup.rotation.y = -Math.PI / 2;
    this.scene.add(this.earthGroup);

    this.createLighting();
    this.createEarth();
    this.createAtmosphere();
    this.createStars();
    this.createEvents();
    this.bindUi();
    this.resize();
    this.animate();
  }

  createLighting() {
    this.scene.add(new THREE.AmbientLight(0x8daac8, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 2.15);
    key.position.set(-3.5, 2.2, 4.5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x4c9ad8, 0.42);
    rim.position.set(4, -1.5, -4);
    this.scene.add(rim);
  }

  createEarth() {
    const geometry = new THREE.SphereGeometry(1, 128, 96);
    this.earthMaterial = new THREE.MeshStandardMaterial({
      color: 0x879ba6,
      roughness: 0.96,
      metalness: 0.0
    });
    this.earthMesh = new THREE.Mesh(geometry, this.earthMaterial);
    this.earthMesh.name = 'EarthSurface';
    this.earthGroup.add(this.earthMesh);

    this.textureLoader.load(
      EARTH_TEXTURE_URL,
      texture => {
        if (this.destroyed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
        this.earthMaterial.map = texture;
        this.earthMaterial.color.set(0xffffff);
        this.earthMaterial.needsUpdate = true;
        this.setStatus('Глобус готов');
      },
      undefined,
      () => {
        this.earthMaterial.map = makeFallbackTexture();
        this.earthMaterial.color.set(0xffffff);
        this.earthMaterial.needsUpdate = true;
        this.setStatus('Поверхность загружена в резервном режиме');
      }
    );
  }

  createAtmosphere() {
    const geometry = new THREE.SphereGeometry(1.035, 96, 64);
    const material = new THREE.MeshBasicMaterial({
      color: 0x4c9cda,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    this.atmosphere = new THREE.Mesh(geometry, material);
    this.earthGroup.add(this.atmosphere);
  }

  createStars() {
    const positions = [];
    for (let i = 0; i < 1700; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const z = (Math.random() * 2) - 1;
      const radius = 38 + Math.random() * 50;
      const radial = Math.sqrt(1 - z * z);
      positions.push(
        radius * radial * Math.cos(theta),
        radius * z,
        radius * radial * Math.sin(theta)
      );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0x9cbde0,
      size: 0.075,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
      depthWrite: false
    });
    this.scene.add(new THREE.Points(geometry, material));
  }

  async loadCountries() {
    const response = await fetch('./data/countries.geojson', { cache: 'force-cache' });
    if (!response.ok) {
      throw new Error('Не удалось загрузить data/countries.geojson: HTTP ' + response.status);
    }
    const collection = await response.json();
    if (!collection || collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      throw new Error('Файл границ имеет неверный формат GeoJSON FeatureCollection.');
    }
    this.features = collection.features.filter(feature => feature && feature.geometry && feature.properties && feature.properties.id);
    this.createCountryOverlay();
    this.populateSearch();
    this.setStatus('Загружено территорий: ' + this.features.length);
  }

  createCountryOverlay() {
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = OVERLAY_WIDTH;
    this.overlayCanvas.height = OVERLAY_HEIGHT;
    this.overlayContext = this.overlayCanvas.getContext('2d', { alpha: true });
    if (!this.overlayContext) throw new Error('Браузер не смог создать Canvas 2D для политического слоя.');

    this.overlayTexture = new THREE.CanvasTexture(this.overlayCanvas);
    this.overlayTexture.colorSpace = THREE.SRGBColorSpace;
    this.overlayTexture.anisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 4);
    this.redrawCountryOverlay();

    const geometry = new THREE.SphereGeometry(1.004, 128, 96);
    const material = new THREE.MeshBasicMaterial({
      map: this.overlayTexture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: false
    });
    this.countryOverlay = new THREE.Mesh(geometry, material);
    this.countryOverlay.name = 'CountryOverlay';
    this.earthGroup.add(this.countryOverlay);
  }

  redrawCountryOverlay() {
    if (!this.overlayContext) return;
    const ctx = this.overlayContext;
    ctx.clearRect(0, 0, OVERLAY_WIDTH, OVERLAY_HEIGHT);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const feature of this.features) {
      const selected = this.selectedFeature && feature.properties.id === this.selectedFeature.properties.id;
      const fill = this.showCountries ? (selected ? 'rgba(83, 177, 245, 0.50)' : rgbaFromHsl(countryColor(feature), 0.31)) : 'rgba(0, 0, 0, 0)';
      const border = selected ? 'rgba(235, 248, 255, 0.98)' : 'rgba(222, 237, 250, 0.68)';
      const width = selected ? 2.4 : 1.05;
      for (const polygon of featurePolygons(feature)) {
        drawPolygon(ctx, polygon, fill, this.showBorders ? border : null, width);
      }
    }

    this.overlayTexture.needsUpdate = true;
    if (this.countryOverlay) this.countryOverlay.visible = this.showCountries || this.showBorders;
  }

  populateSearch() {
    const list = document.getElementById('country-list');
    list.replaceChildren();
    const sorted = [...this.features].sort((a, b) => this.displayName(a).localeCompare(this.displayName(b), 'ru'));
    for (const feature of sorted) {
      const option = document.createElement('option');
      option.value = this.displayName(feature);
      const iso = feature.properties.iso_a3;
      option.label = iso ? this.displayName(feature) + ' (' + iso + ')' : this.displayName(feature);
      list.appendChild(option);
    }
  }

  displayName(feature) {
    return feature.properties.name_ru || feature.properties.name || feature.properties.name_en || 'Unknown territory';
  }

  findCountryByQuery(query) {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return null;
    return this.features.find(feature => {
      const p = feature.properties;
      return [p.name, p.name_en, p.name_ru, p.iso_a3, p.id]
        .filter(Boolean)
        .some(value => String(value).toLocaleLowerCase() === normalized);
    }) || this.features.find(feature => {
      const p = feature.properties;
      return [p.name, p.name_en, p.name_ru, p.iso_a3]
        .filter(Boolean)
        .some(value => String(value).toLocaleLowerCase().includes(normalized));
    }) || null;
  }

  selectFeature(feature, focus = false) {
    this.selectedFeature = feature || null;
    this.redrawCountryOverlay();
    this.updateCountryPanel();

    if (feature && focus) {
      const center = getCountryCenter(feature);
      this.earthGroup.rotation.y = -Math.PI / 2 - (center.longitude * Math.PI / 180);
      this.earthGroup.rotation.x = center.latitude * Math.PI / 180;
    }
  }

  updateCountryPanel() {
    const name = document.getElementById('country-name');
    const meta = document.getElementById('country-meta');
    const region = document.getElementById('country-region');
    const iso = document.getElementById('country-iso');
    const id = document.getElementById('country-id');

    if (!this.selectedFeature) {
      name.textContent = 'Не выбрано';
      meta.textContent = 'Нажмите на страну на глобусе';
      region.textContent = '—';
      iso.textContent = '—';
      id.textContent = '—';
      return;
    }

    const p = this.selectedFeature.properties;
    name.textContent = this.displayName(this.selectedFeature);
    meta.textContent = p.sovereignty ? 'Суверенитет / администрация: ' + p.sovereignty : 'Территория';
    region.textContent = p.subregion || p.region || '—';
    iso.textContent = p.iso_a3 || 'нет кода';
    id.textContent = p.id || '—';
  }

  setStatus(message) {
    const status = document.getElementById('load-status');
    if (status) status.textContent = message;
    const light = document.querySelector('.status-light');
    if (light && (message.indexOf('Загружено') === 0 || message.indexOf('Глобус готов') === 0)) {
      light.classList.add('ready');
    }
  }

  createEvents() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', event => {
      this.pointerOrigin = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    });
    canvas.addEventListener('pointerup', event => {
      if (!this.pointerOrigin || this.pointerOrigin.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.pointerOrigin.x;
      const dy = event.clientY - this.pointerOrigin.y;
      this.pointerOrigin = null;
      if ((dx * dx) + (dy * dy) < 20) this.pickCountry(event);
    });
    canvas.addEventListener('pointercancel', () => { this.pointerOrigin = null; });
    window.addEventListener('resize', () => this.resize());
  }

  bindUi() {
    const search = document.getElementById('country-search');
    const searchAction = () => {
      const feature = this.findCountryByQuery(search.value);
      if (feature) {
        this.selectFeature(feature, true);
        search.value = this.displayName(feature);
      } else {
        this.setStatus('Государство не найдено');
      }
    };
    document.getElementById('search-button').addEventListener('click', searchAction);
    search.addEventListener('keydown', event => {
      if (event.key === 'Enter') searchAction();
    });
    document.getElementById('clear-selection').addEventListener('click', () => this.selectFeature(null));
    document.getElementById('reset-view').addEventListener('click', () => {
      this.earthGroup.rotation.set(0, -Math.PI / 2, 0);
      this.camera.position.set(0, 0, 3.75);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
      this.selectFeature(null);
    });

    document.getElementById('toggle-terrain').addEventListener('change', event => {
      this.showTerrain = event.target.checked;
      this.earthMesh.visible = this.showTerrain;
    });
    document.getElementById('toggle-countries').addEventListener('change', event => {
      this.showCountries = event.target.checked;
      if (this.countryOverlay) this.countryOverlay.visible = this.showCountries || this.showBorders;
    });
    document.getElementById('toggle-borders').addEventListener('change', event => {
      this.showBorders = event.target.checked;
      this.redrawCountryOverlay();
    });
  }

  pickCountry(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersections = this.raycaster.intersectObject(this.earthMesh, false);
    if (!intersections.length) return;

    const localPoint = this.earthGroup.worldToLocal(intersections[0].point.clone()).normalize();
    const coordinates = sphereToLonLat(localPoint, 1);
    const feature = findCountryAt(coordinates.longitude, coordinates.latitude, this.features);
    document.getElementById('coordinate-readout').textContent =
      'LAT ' + coordinates.latitude.toFixed(2) + '° / LON ' + coordinates.longitude.toFixed(2) + '°';
    this.selectFeature(feature);
  }

  resize() {
    const width = Math.max(1, this.mount.clientWidth);
    const height = Math.max(1, this.mount.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  }

  animate() {
    if (this.destroyed) return;
    requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.destroyed = true;
    this.controls.dispose();
    this.renderer.dispose();
    if (this.overlayTexture) this.overlayTexture.dispose();
    this.earthMesh.geometry.dispose();
    this.earthMaterial.dispose();
    if (this.countryOverlay) {
      this.countryOverlay.geometry.dispose();
      this.countryOverlay.material.dispose();
    }
    if (this.atmosphere) {
      this.atmosphere.geometry.dispose();
      this.atmosphere.material.dispose();
    }
  }
}
