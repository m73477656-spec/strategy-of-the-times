const SOURCES = {
  earthTexture: "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a002900/a002915/bluemarble-2048.png",
  countries: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
  countriesFallback: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",
  admin1Fallback: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
  geoBoundaries: "https://www.geoboundaries.org/api/current/gbOpen"
};

const elements = {
  globe: document.querySelector("#globe"),
  mapStatus: document.querySelector("#map-status"),
  searchForm: document.querySelector("#country-form"),
  searchInput: document.querySelector("#country-search"),
  countryOptions: document.querySelector("#country-options"),
  resetButton: document.querySelector("#reset-view"),
  politicalMode: document.querySelector("#political-mode"),
  surfaceMode: document.querySelector("#surface-mode"),
  panelKicker: document.querySelector("#panel-kicker"),
  panelIndex: document.querySelector("#panel-index"),
  selectionEyebrow: document.querySelector("#selection-eyebrow"),
  selectionTitle: document.querySelector("#selection-title"),
  selectionDescription: document.querySelector("#selection-description"),
  divisionTitle: document.querySelector("#division-title"),
  divisionBadge: document.querySelector("#division-badge"),
  provinceList: document.querySelector("#province-list"),
  sourceStatus: document.querySelector("#source-status")
};

const state = {
  globe: null,
  countries: [],
  selectedCountry: null,
  provinces: [],
  selectedProvince: null,
  showPolitical: true,
  hoveredFeature: null,
  boundaryMetadata: null,
  fallbackAdmin1Promise: null,
  provinceCache: new Map(),
  activeProvinceController: null,
  provinceRequestId: 0,
  resizeObserver: null
};

const numberFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

function setMapStatus(message, isError = false) {
  elements.mapStatus.classList.toggle("is-error", isError);
  elements.mapStatus.lastChild.textContent = ` ${message}`;
}

function setSourceStatus(message, isError = false) {
  const text = document.createElement("span");
  text.textContent = message;
  elements.sourceStatus.replaceChildren();
  const dot = document.createElement("span");
  dot.className = "source-dot";
  if (isError) dot.style.background = "#e39b7b";
  elements.sourceStatus.append(dot, text);
}

function firstValue(object, keys) {
  for (const key of keys) {
    const value = object?.[key];
    if (value !== undefined && value !== null && value !== "" && value !== "-99") return value;
  }
  return null;
}

function getCountryName(feature) {
  const properties = feature?.properties ?? {};
  return String(firstValue(properties, ["ADMIN", "NAME_EN", "NAME", "name", "NAME_LONG", "SOVEREIGNT"]) ?? "Неизвестная территория");
}

function getProvinceName(feature) {
  const properties = feature?.properties ?? {};
  return String(firstValue(properties, ["shapeName", "name", "NAME_1", "admin1Name", "NAME", "gn_name"]) ?? "Регион без названия");
}

function getIso3(feature) {
  const properties = feature?.properties ?? {};
  const value = firstValue(properties, ["ADM0_A3", "adm0_a3", "ISO_A3", "iso_a3", "SOV_A3", "shapeGroup"]);
  if (!value) return null;
  const code = String(value).trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

function getFeatureCenter(feature) {
  const properties = feature?.properties ?? {};
  const rawLongitude = firstValue(properties, ["LABEL_X", "label_x", "labelLon", "INTPTLON"]);
  const rawLatitude = firstValue(properties, ["LABEL_Y", "label_y", "labelLat", "INTPTLAT"]);
  const labelLongitude = Number(rawLongitude);
  const labelLatitude = Number(rawLatitude);
  if (rawLongitude !== null && rawLatitude !== null && Number.isFinite(labelLongitude) && Number.isFinite(labelLatitude)) {
    return { lat: labelLatitude, lng: labelLongitude };
  }

  const coordinates = [];
  collectCoordinatePairs(feature?.geometry?.coordinates, coordinates);
  if (coordinates.length === 0) return { lat: 20, lng: 0 };
  let longitudeX = 0;
  let longitudeY = 0;
  let latitudeSum = 0;
  for (const [longitude, latitude] of coordinates) {
    const radians = longitude * Math.PI / 180;
    longitudeX += Math.cos(radians);
    longitudeY += Math.sin(radians);
    latitudeSum += latitude;
  }
  return {
    lat: latitudeSum / coordinates.length,
    lng: Math.atan2(longitudeY, longitudeX) * 180 / Math.PI
  };
}

function collectCoordinatePairs(value, output) {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === "number" && typeof value[1] === "number") {
    output.push([value[0], value[1]]);
    return;
  }
  for (const child of value) collectCoordinatePairs(child, output);
}

function getFeatureSpan(feature) {
  const points = [];
  collectCoordinatePairs(feature?.geometry?.coordinates, points);
  if (points.length === 0) return 50;

  let minLat = 90;
  let maxLat = -90;
  const longitudes = [];
  for (const [longitude, latitude] of points) {
    minLat = Math.min(minLat, latitude);
    maxLat = Math.max(maxLat, latitude);
    longitudes.push((longitude + 360) % 360);
  }

  longitudes.sort((a, b) => a - b);
  let largestGap = 0;
  for (let index = 0; index < longitudes.length; index += 1) {
    const current = longitudes[index];
    const next = index === longitudes.length - 1 ? longitudes[0] + 360 : longitudes[index + 1];
    largestGap = Math.max(largestGap, next - current);
  }
  const longitudeSpan = 360 - largestGap;
  const middleLatitude = (maxLat + minLat) / 2;
  return Math.max(maxLat - minLat, longitudeSpan * Math.cos(middleLatitude * Math.PI / 180));
}

function zoomToFeature(feature) {
  if (!state.globe || !feature) return;
  const center = getFeatureCenter(feature);
  const span = getFeatureSpan(feature);
  const altitude = Math.max(0.68, Math.min(2.35, 0.62 + span / 58));
  state.globe.pointOfView({ lat: center.lat, lng: center.lng, altitude }, 1050);
  const controls = state.globe.controls?.();
  if (controls) controls.autoRotate = false;
}

function polygonFill(feature) {
  const isProvince = feature.__kind === "province";
  if (feature === state.selectedProvince) return "rgba(245, 220, 159, 0.42)";
  if (feature === state.hoveredFeature) return isProvince ? "rgba(119, 227, 214, 0.38)" : "rgba(119, 227, 214, 0.31)";
  if (isProvince) return "rgba(91, 196, 191, 0.10)";
  if (feature === state.selectedCountry) return "rgba(99, 211, 199, 0.31)";
  const hue = Math.abs(hashValue(getCountryName(feature))) % 360;
  return `hsla(${hue}, 39%, 48%, 0.13)`;
}

function hashValue(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) hash = (hash * 33 + value.charCodeAt(index)) | 0;
  return hash;
}

function polygonStroke(feature) {
  if (feature === state.selectedProvince) return "rgba(255, 235, 185, 0.98)";
  if (feature.__kind === "province") return "rgba(135, 222, 214, 0.82)";
  if (feature === state.selectedCountry) return "rgba(245, 225, 175, 0.98)";
  if (feature === state.hoveredFeature) return "rgba(180, 246, 232, 0.98)";
  return "rgba(183, 219, 226, 0.58)";
}

function polygonAltitude(feature) {
  if (feature === state.selectedProvince) return 0.007;
  if (feature.__kind === "province") return 0.0045;
  if (feature === state.selectedCountry || feature === state.hoveredFeature) return 0.003;
  return 0.0015;
}

function updatePolygonLayer() {
  if (!state.globe) return;
  const features = state.showPolitical ? [...state.countries, ...state.provinces] : [];
  state.globe
    .polygonsData(features)
    .polygonCapColor(polygonFill)
    .polygonSideColor(feature => feature.__kind === "province" ? "rgba(94, 190, 186, 0.13)" : "rgba(72, 142, 161, 0.12)")
    .polygonStrokeColor(polygonStroke)
    .polygonAltitude(polygonAltitude)
    .polygonsTransitionDuration(420);
}

function safeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character]);
}

function initGlobe() {
  if (typeof window.Globe !== "function") {
    throw new Error("Не загрузилась библиотека Globe.gl с CDN.");
  }

  state.globe = new window.Globe(elements.globe, { animateIn: true, waitForGlobeReady: true })
    .globeImageUrl(SOURCES.earthTexture)
    .backgroundColor("rgba(0,0,0,0)")
    .showAtmosphere(true)
    .atmosphereColor("#4b9eaa")
    .atmosphereAltitude(0.14)
    .showGraticules(true)
    .polygonGeoJsonGeometry(feature => feature.geometry)
    .polygonLabel(feature => {
      const title = feature.__kind === "province" ? getProvinceName(feature) : getCountryName(feature);
      const subtitle = feature.__kind === "province" ? getCountryName(state.selectedCountry) : (getIso3(feature) ?? "");
      return `<div class="geo-tooltip"><strong>${safeHtml(title)}</strong><span>${safeHtml(subtitle)}</span></div>`;
    })
    .polygonCapCurvatureResolution(2.5)
    .polygonsTransitionDuration(420)
    .onPolygonHover(feature => {
      state.hoveredFeature = feature ?? null;
      elements.globe.style.cursor = feature ? "pointer" : "grab";
      state.globe.polygonCapColor(polygonFill).polygonStrokeColor(polygonStroke);
    })
    .onPolygonClick(feature => {
      if (!feature) return;
      if (feature.__kind === "province") {
        selectProvince(feature);
      } else {
        selectCountry(feature, true);
      }
    })
    .onGlobeClick(() => {
      if (state.selectedCountry) resetSelection();
    });

  const controls = state.globe.controls?.();
  if (controls) {
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controls.autoRotateSpeed = 0.22;
    controls.minDistance = 115;
    controls.maxDistance = 430;
  }

  const resize = () => {
    const width = Math.max(1, elements.globe.clientWidth);
    const height = Math.max(1, elements.globe.clientHeight);
    state.globe.width(width).height(height);
  };

  if ("ResizeObserver" in window) {
    state.resizeObserver = new ResizeObserver(resize);
    state.resizeObserver.observe(elements.globe);
  } else {
    window.addEventListener("resize", resize, { passive: true });
  }
  resize();
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { Accept: "application/geo+json, application/json", ...(options.headers ?? {}) } });
  if (!response.ok) throw new Error(`HTTP ${response.status} при загрузке ${new URL(url).hostname}`);
  return response.json();
}

async function loadCountries() {
  setMapStatus("Загрузка границ государств…");
  let collection;
  try {
    collection = await fetchJson(SOURCES.countries);
  } catch (primaryError) {
    console.warn("Не удалось загрузить Natural Earth 1:50m; используется обзорный слой 1:110m.", primaryError);
    collection = await fetchJson(SOURCES.countriesFallback);
  }

  if (!Array.isArray(collection.features)) {
    throw new Error("Набор границ стран не содержит GeoJSON FeatureCollection.");
  }

  state.countries = collection.features
    .filter(feature => feature?.geometry && ["Polygon", "MultiPolygon"].includes(feature.geometry.type))
    .map((feature, index) => ({
      ...feature,
      id: `country:${getIso3(feature) ?? getCountryName(feature)}:${index}`,
      __kind: "country"
    }));

  populateCountryOptions();
  updatePolygonLayer();
  setMapStatus(`Границы загружены · ${numberFormatter.format(state.countries.length)} территорий`);
  setSourceStatus("Natural Earth · государственные границы");
}

function populateCountryOptions() {
  const fragment = document.createDocumentFragment();
  const sorted = [...state.countries].sort((a, b) => getCountryName(a).localeCompare(getCountryName(b), "ru"));
  for (const feature of sorted) {
    const option = document.createElement("option");
    option.value = getCountryName(feature);
    const iso = getIso3(feature);
    if (iso) option.label = iso;
    fragment.append(option);
  }
  elements.countryOptions.replaceChildren(fragment);
}

function findCountry(query) {
  const normalized = query.trim().toLocaleLowerCase("ru-RU");
  if (!normalized) return null;
  return state.countries.find(feature => {
    const name = getCountryName(feature).toLocaleLowerCase("ru-RU");
    const iso = getIso3(feature)?.toLocaleLowerCase("ru-RU") ?? "";
    return name === normalized || iso === normalized;
  }) ?? state.countries.find(feature => getCountryName(feature).toLocaleLowerCase("ru-RU").startsWith(normalized));
}

async function selectCountry(feature, zoom = true) {
  if (!feature) return;
  state.selectedCountry = feature;
  state.selectedProvince = null;
  state.provinces = [];
  state.boundaryMetadata = null;
  state.hoveredFeature = null;
  elements.searchInput.value = getCountryName(feature);
  renderCountryPanel();
  updatePolygonLayer();
  if (zoom) zoomToFeature(feature);
  await loadProvinces(feature);
}

async function loadProvinces(countryFeature) {
  const requestId = ++state.provinceRequestId;
  if (state.activeProvinceController) state.activeProvinceController.abort();
  state.activeProvinceController = null;

  const iso = getIso3(countryFeature);
  const countryName = getCountryName(countryFeature);
  if (!iso) {
    state.provinces = [];
    state.boundaryMetadata = null;
    renderCountryPanel("Для этой территории нет надёжного ISO-3 кода для запроса ADM1.");
    setMapStatus(`Выбрана территория · ${countryName}`);
    return;
  }

  const cached = state.provinceCache.get(iso);
  if (cached) {
    state.provinces = cached.provinces;
    state.boundaryMetadata = cached.metadata;
    updatePolygonLayer();
    renderCountryPanel(state.provinces.length ? null : "Для этой территории в источнике нет границ ADM1.");
    setMapStatus(`${countryName} · ${numberFormatter.format(state.provinces.length)} административных единиц`);
    setSourceStatus(`${state.boundaryMetadata.provider} · ${state.boundaryMetadata.year || "ADM1"}`);
    return;
  }

  const controller = new AbortController();
  state.activeProvinceController = controller;
  elements.provinceList.replaceChildren(makeLoadingRow(`Получение административных границ для ${countryName}…`));
  setMapStatus(`Загрузка провинций · ${countryName}`);
  setSourceStatus("Запрос ADM1 к geoBoundaries");

  try {
    const metadata = await fetchJson(`${SOURCES.geoBoundaries}/${encodeURIComponent(iso)}/ADM1/`, { signal: controller.signal });
    if (requestId !== state.provinceRequestId) return;
    const geometryUrl = metadata.simplifiedGeometryGeoJSON || metadata.gjDownloadURL;
    if (!geometryUrl) throw new Error("geoBoundaries не вернул ссылку на GeoJSON ADM1.");
    const collection = await fetchJson(geometryUrl, { signal: controller.signal });
    if (requestId !== state.provinceRequestId) return;
    state.provinces = normalizeProvinceFeatures(collection.features, countryFeature);
    state.boundaryMetadata = {
      source: "geoBoundaries",
      license: metadata.boundaryLicense ?? "Лицензия указана в карточке geoBoundaries",
      provider: metadata.boundarySource ?? "geoBoundaries",
      year: metadata.boundaryYearRepresented ?? metadata.boundaryYear ?? ""
    };
    state.provinceCache.set(iso, { provinces: state.provinces, metadata: state.boundaryMetadata });
    updatePolygonLayer();
    renderCountryPanel(state.provinces.length ? null : "Источник не содержит границ ADM1 для этой территории.");
    setMapStatus(`${countryName} · ${numberFormatter.format(state.provinces.length)} административных единиц`);
    setSourceStatus(`geoBoundaries · ${state.boundaryMetadata.year || "ADM1"} · лицензия источника`);
  } catch (error) {
    if (error.name === "AbortError" || requestId !== state.provinceRequestId) return;
    console.warn(`geoBoundaries ADM1 недоступен для ${iso}; запрашивается резервный слой Natural Earth.`, error);
    try {
      const fallback = await loadNaturalEarthAdmin1(iso);
      if (requestId !== state.provinceRequestId) return;
      state.provinces = normalizeProvinceFeatures(fallback, countryFeature);
      state.boundaryMetadata = { source: "Natural Earth", license: "Public domain", provider: "Natural Earth 1:10m", year: "5.1.x" };
      state.provinceCache.set(iso, { provinces: state.provinces, metadata: state.boundaryMetadata });
      updatePolygonLayer();
      renderCountryPanel(state.provinces.length ? null : "В доступных наборах данных нет границ ADM1 для этой территории.");
      setMapStatus(`${countryName} · ${numberFormatter.format(state.provinces.length)} регионов в резервном слое`);
      setSourceStatus("Natural Earth 1:10m · резервные границы");
    } catch (fallbackError) {
      if (requestId !== state.provinceRequestId) return;
      console.error("Не удалось загрузить ADM1 ни из geoBoundaries, ни из Natural Earth.", fallbackError);
      state.provinces = [];
      renderCountryPanel("Не удалось получить границы регионов. Страна и её государственная граница остаются доступны.");
      setMapStatus(`ADM1 недоступен · ${countryName}`, true);
      setSourceStatus("Не удалось загрузить ADM1", true);
    }
  } finally {
    if (requestId === state.provinceRequestId && state.activeProvinceController === controller) {
      state.activeProvinceController = null;
    }
  }
}

function normalizeProvinceFeatures(features, countryFeature) {
  if (!Array.isArray(features)) return [];
  return features
    .filter(feature => feature?.geometry && ["Polygon", "MultiPolygon"].includes(feature.geometry.type))
    .map((feature, index) => ({
      ...feature,
      id: `province:${getIso3(countryFeature) ?? getCountryName(countryFeature)}:${firstValue(feature.properties ?? {}, ["shapeID", "shapeISO", "shapeID_1", "ISO_1", "GID_1"]) ?? getProvinceName(feature)}:${index}`,
      __kind: "province",
      __countryFeature: countryFeature
    }))
    .sort((a, b) => getProvinceName(a).localeCompare(getProvinceName(b), "ru"));
}

async function loadNaturalEarthAdmin1(iso) {
  if (!state.fallbackAdmin1Promise) {
    state.fallbackAdmin1Promise = fetchJson(SOURCES.admin1Fallback)
      .then(collection => Array.isArray(collection.features) ? collection.features : [])
      .catch(error => {
        state.fallbackAdmin1Promise = null;
        throw error;
      });
  }
  const features = await state.fallbackAdmin1Promise;
  return features.filter(feature => {
    const properties = feature.properties ?? {};
    const countryIso = firstValue(properties, ["adm0_a3", "ADM0_A3", "SOV_A3"]);
    return String(countryIso ?? "").toUpperCase() === iso;
  });
}

function makeLoadingRow(message) {
  const node = document.createElement("div");
  node.className = "loading-row";
  node.textContent = message;
  return node;
}

function makeEmptyState(message) {
  const wrapper = document.createElement("div");
  wrapper.className = "empty-state";
  const icon = document.createElement("span");
  icon.className = "empty-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "⌖";
  const text = document.createElement("p");
  text.textContent = message;
  wrapper.append(icon, text);
  return wrapper;
}

function renderCountryPanel(message = null) {
  const country = state.selectedCountry;
  if (!country) return renderGlobalPanel();
  const properties = country.properties ?? {};
  const name = getCountryName(country);
  const iso = getIso3(country) ?? "—";
  const continent = firstValue(properties, ["CONTINENT", "continent"]) ?? "—";
  const population = Number(firstValue(properties, ["POP_EST", "pop_est"]));

  elements.panelKicker.textContent = "ВЫБРАННАЯ ТЕРРИТОРИЯ";
  elements.panelIndex.textContent = `${iso} / ADM 1`;
  elements.selectionEyebrow.textContent = continent.toLocaleUpperCase("ru-RU");
  elements.selectionTitle.textContent = name;
  elements.selectionDescription.textContent = "Государственная граница выделена на глобусе. Внутренние границы загружаются отдельно для выбранной страны.";
  elements.divisionTitle.textContent = "Провинции и регионы";
  elements.divisionBadge.textContent = state.boundaryMetadata?.source === "Natural Earth" ? "ADM 1 · NE" : "ADM 1";

  const stats = [
    { label: "ISO 3166-1", value: iso, hint: "код территории" },
    { label: "НАСЕЛЕНИЕ · ОЦЕНКА", value: Number.isFinite(population) && population > 0 ? numberFormatter.format(population) : "—", hint: "Natural Earth" }
  ];
  const statGrid = document.querySelector("#stat-grid");
  statGrid.replaceChildren();
  for (const stat of stats) {
    const card = document.createElement("div");
    card.className = "stat-card";
    const label = document.createElement("span");
    label.className = "stat-label";
    label.textContent = stat.label;
    const value = document.createElement("strong");
    value.textContent = stat.value;
    const hint = document.createElement("small");
    hint.textContent = stat.hint;
    card.append(label, value, hint);
    statGrid.append(card);
  }

  if (message) {
    elements.provinceList.replaceChildren(makeEmptyState(message));
  } else if (state.provinces.length === 0) {
    elements.provinceList.replaceChildren(makeLoadingRow("Ожидание данных ADM1…"));
  } else {
    const fragment = document.createDocumentFragment();
    for (const province of state.provinces) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `province-item${province === state.selectedProvince ? " is-selected" : ""}`;
      button.addEventListener("click", () => selectProvince(province));
      const label = document.createElement("span");
      label.textContent = getProvinceName(province);
      const code = document.createElement("em");
      code.textContent = firstValue(province.properties, ["shapeISO", "iso_3166_2", "HASC_1", "postal"]) ?? "ADM1";
      button.append(label, code);
      fragment.append(button);
    }
    elements.provinceList.replaceChildren(fragment);
  }

  const source = state.boundaryMetadata;
  if (source) {
    setSourceStatus(`${source.provider} · ${source.license}`);
  } else if (message) {
    setSourceStatus("Границы регионов не найдены", true);
  }
}

function selectProvince(feature) {
  state.selectedProvince = feature;
  state.hoveredFeature = null;
  updatePolygonLayer();
  renderCountryPanel();
  elements.selectionEyebrow.textContent = "АДМИНИСТРАТИВНЫЙ РЕГИОН";
  elements.selectionTitle.textContent = getProvinceName(feature);
  elements.selectionDescription.textContent = `Регион входит в состав ${getCountryName(state.selectedCountry)}. Нажмите на государственную границу или кнопку «Весь мир», чтобы вернуться к общему масштабу.`;
  elements.panelIndex.textContent = `${getIso3(state.selectedCountry) ?? "—"} / REGION`;
  const controls = state.globe.controls?.();
  if (controls) controls.autoRotate = false;
}

function renderGlobalPanel() {
  elements.panelKicker.textContent = "ОБЗОР МИРА";
  elements.panelIndex.textContent = "GLOBAL / 00";
  elements.selectionEyebrow.textContent = "ГЛОБАЛЬНЫЙ МАСШТАБ";
  elements.selectionTitle.textContent = "Выберите страну";
  elements.selectionDescription.textContent = "Вращайте глобус и нажмите на государство, чтобы открыть его административное деление первого уровня.";
  elements.divisionTitle.textContent = "Провинции и регионы";
  elements.divisionBadge.textContent = "ADM 1";
  const statGrid = document.querySelector("#stat-grid");
  statGrid.replaceChildren();
  const cards = [
    { label: "СТРАНЫ / ТЕРРИТОРИИ", value: numberFormatter.format(state.countries.length), hint: "в наборе Natural Earth" },
    { label: "СЛОЙ РЕГИОНОВ", value: "ADM 1", hint: "по выбору страны" }
  ];
  for (const stat of cards) {
    const card = document.createElement("div");
    card.className = "stat-card";
    const label = document.createElement("span");
    label.className = "stat-label";
    label.textContent = stat.label;
    const value = document.createElement("strong");
    value.textContent = stat.value;
    const hint = document.createElement("small");
    hint.textContent = stat.hint;
    card.append(label, value, hint);
    statGrid.append(card);
  }
  elements.provinceList.replaceChildren(makeEmptyState("Выберите страну на глобусе или через поиск."));
  setSourceStatus("Natural Earth · государственные границы");
}

function resetSelection() {
  state.provinceRequestId += 1;
  if (state.activeProvinceController) state.activeProvinceController.abort();
  state.activeProvinceController = null;
  state.selectedCountry = null;
  state.selectedProvince = null;
  state.provinces = [];
  state.boundaryMetadata = null;
  state.hoveredFeature = null;
  elements.searchInput.value = "";
  updatePolygonLayer();
  renderGlobalPanel();
  const controls = state.globe?.controls?.();
  if (controls) controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.globe?.pointOfView({ lat: 18, lng: 12, altitude: 2.35 }, 1000);
  setMapStatus(`Глобальный обзор · ${numberFormatter.format(state.countries.length)} территорий`);
}

function setPoliticalMode(enabled) {
  state.showPolitical = enabled;
  elements.politicalMode.classList.toggle("is-active", enabled);
  elements.surfaceMode.classList.toggle("is-active", !enabled);
  elements.politicalMode.setAttribute("aria-pressed", String(enabled));
  elements.surfaceMode.setAttribute("aria-pressed", String(!enabled));
  updatePolygonLayer();
}

function bindEvents() {
  elements.searchForm.addEventListener("submit", event => {
    event.preventDefault();
    const feature = findCountry(elements.searchInput.value);
    if (feature) {
      setPoliticalMode(true);
      void selectCountry(feature, true);
    } else if (elements.searchInput.value.trim()) {
      setMapStatus("Страна не найдена в наборе Natural Earth.", true);
    }
  });

  elements.searchInput.addEventListener("change", () => {
    const feature = findCountry(elements.searchInput.value);
    if (feature) {
      setPoliticalMode(true);
      void selectCountry(feature, true);
    }
  });

  elements.resetButton.addEventListener("click", resetSelection);
  elements.politicalMode.addEventListener("click", () => setPoliticalMode(true));
  elements.surfaceMode.addEventListener("click", () => setPoliticalMode(false));
}

async function start() {
  try {
    initGlobe();
    bindEvents();
    await loadCountries();
    state.globe.pointOfView({ lat: 18, lng: 12, altitude: 2.35 }, 0);
    renderGlobalPanel();
  } catch (error) {
    console.error("Ошибка инициализации карты:", error);
    setMapStatus(error.message || "Не удалось запустить карту.", true);
    setSourceStatus("Ошибка загрузки карты", true);
    elements.selectionTitle.textContent = "Карта недоступна";
    elements.selectionDescription.textContent = "Проверьте подключение к CDN и источникам географических данных, затем обновите страницу.";
  }
}

void start();
