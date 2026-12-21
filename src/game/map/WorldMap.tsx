import { useMemo, useState } from "react";
import type { WorldFeature, WorldFeatureCollection } from "./world-data";
import { getFeaturePolygons } from "./world-data";

interface WorldMapProps {
  features: WorldFeatureCollection | null;
  selectedIso3: string | null;
  onSelectCountry: (iso3: string) => void;
}

const REGION_COLORS: Record<string, string> = {
  Africa: "#315e62",
  Americas: "#526c78",
  Asia: "#63704e",
  Europe: "#6b6379",
  Oceania: "#8a7052"
};

function project(longitude: number, latitude: number): [number, number] {
  return [
    ((longitude + 180) / 360) * 1200,
    ((90 - latitude) / 180) * 600
  ];
}

function ringPath(ring: number[][]): string {
  const segments: number[][][] = [[]];
  let previousLongitude: number | null = null;

  for (const point of ring) {
    const longitude = point[0] ?? 0;
    const latitude = point[1] ?? 0;
    if (previousLongitude !== null && Math.abs(longitude - previousLongitude) > 180) {
      segments.push([]);
    }
    segments[segments.length - 1]?.push([longitude, latitude]);
    previousLongitude = longitude;
  }

  return segments
    .filter((segment) => segment.length >= 3)
    .map((segment) => {
      const first = segment[0];
      if (!first) return "";
      const [startX, startY] = project(first[0] ?? 0, first[1] ?? 0);
      const commands = segment.slice(1).map((point) => {
        const [x, y] = project(point[0] ?? 0, point[1] ?? 0);
        return `L${x.toFixed(2)},${y.toFixed(2)}`;
      });
      return `M${startX.toFixed(2)},${startY.toFixed(2)} ${commands.join(" ")} Z`;
    })
    .join(" ");
}

function featurePath(feature: WorldFeature): string {
  return getFeaturePolygons(feature)
    .map((polygon) => polygon.map(ringPath).join(" "))
    .join(" ");
}

function featureColor(feature: WorldFeature, selectedIso3: string | null): string {
  const iso3 = feature.properties.iso_a3 ?? "";
  if (selectedIso3 && iso3 === selectedIso3) return "#e7b96a";
  const region = feature.properties.region ?? "";
  return REGION_COLORS[region] ?? "#52616b";
}

export function WorldMap({ features, selectedIso3, onSelectCountry }: WorldMapProps) {
  const [hoveredIso3, setHoveredIso3] = useState<string | null>(null);
  const paths = useMemo(
    () => features?.features.map((feature) => ({
      feature,
      path: featurePath(feature),
      iso3: feature.properties.iso_a3 ?? "",
      name: feature.properties.name_ru ?? feature.properties.name_en ?? "Территория"
    })) ?? [],
    [features]
  );

  if (!features) {
    return (
      <div className="map-loading" role="status">
        <span className="loading-pulse" />
        <strong>Загрузка политической географии</strong>
        <span>Границы Natural Earth · 1:50m</span>
      </div>
    );
  }

  return (
    <svg
      className="political-map"
      viewBox="0 0 1200 600"
      role="img"
      aria-label="Интерактивная политическая карта мира"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="ocean-gradient" x1="0" x2="0.9" y1="0" y2="1">
          <stop offset="0%" stopColor="#0d2737" />
          <stop offset="100%" stopColor="#071722" />
        </linearGradient>
        <pattern id="map-grid" width="100" height="50" patternUnits="userSpaceOnUse">
          <path d="M 100 0 L 0 0 0 50" fill="none" stroke="#7193a0" strokeOpacity="0.13" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="1200" height="600" fill="url(#ocean-gradient)" />
      <rect width="1200" height="600" fill="url(#map-grid)" />
      {[150, 300, 450].map((y) => (
        <line key={y} x1="0" y1={y} x2="1200" y2={y} className="map-graticule" />
      ))}
      {[200, 400, 600, 800, 1000].map((x) => (
        <line key={x} x1={x} y1="0" x2={x} y2="600" className="map-graticule" />
      ))}
      <g className="country-layer">
        {paths.map(({ feature, path, iso3, name }) => {
          const selected = iso3 !== "" && iso3 === selectedIso3;
          const hovered = iso3 !== "" && iso3 === hoveredIso3;
          return (
            <path
              key={iso3 && iso3 !== "-99" ? iso3 : name}
              d={path}
              fill={featureColor(feature, selectedIso3)}
              fillRule="evenodd"
              stroke={selected ? "#f5d69c" : hovered ? "#c4d6dc" : "#101c25"}
              strokeWidth={selected ? 2 : hovered ? 1.7 : 0.8}
              vectorEffect="non-scaling-stroke"
              className={selected ? "country-shape country-shape--selected" : "country-shape"}
              tabIndex={iso3 ? 0 : -1}
              role={iso3 ? "button" : undefined}
              aria-label={name}
              onMouseEnter={() => setHoveredIso3(iso3 || null)}
              onMouseLeave={() => setHoveredIso3(null)}
              onFocus={() => setHoveredIso3(iso3 || null)}
              onBlur={() => setHoveredIso3(null)}
              onClick={() => iso3 && onSelectCountry(iso3)}
              onKeyDown={(event) => {
                if ((event.key === "Enter" || event.key === " ") && iso3) {
                  event.preventDefault();
                  onSelectCountry(iso3);
                }
              }}
            >
              <title>{name}</title>
            </path>
          );
        })}
      </g>
      <g className="map-labels" aria-hidden="true">
        <text x="600" y="34" textAnchor="middle">WORLD · POLITICAL VIEW</text>
        <text x="22" y="576">180° W</text>
        <text x="1178" y="576" textAnchor="end">180° E</text>
      </g>
    </svg>
  );
}
