import { useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { WorldFeature, WorldFeatureCollection } from "./world-data";
import { findFeatureAt, getFeaturePolygons } from "./world-data";

interface WorldGlobeProps {
  features: WorldFeatureCollection | null;
  selectedIso3: string | null;
  onSelectCountry: (iso3: string) => void;
  rotation: number;
  zoom: number;
}

function vectorFromLonLat(longitude: number, latitude: number, radius = 1.004): THREE.Vector3 {
  const lon = THREE.MathUtils.degToRad(longitude);
  const lat = THREE.MathUtils.degToRad(latitude);
  const cosLat = Math.cos(lat);
  return new THREE.Vector3(
    cosLat * Math.cos(lon) * radius,
    Math.sin(lat) * radius,
    cosLat * Math.sin(lon) * radius
  );
}

function createEarthTexture(
  features: readonly WorldFeature[],
  selectedIso3: string | null
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the globe texture canvas.");

  const ocean = context.createLinearGradient(0, 0, 0, canvas.height);
  ocean.addColorStop(0, "#102e40");
  ocean.addColorStop(0.55, "#0b2433");
  ocean.addColorStop(1, "#071722");
  context.fillStyle = ocean;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.strokeStyle = "rgba(151, 190, 195, 0.12)";
  context.lineWidth = 1;
  for (let latitude = -60; latitude <= 60; latitude += 30) {
    const y = ((90 - latitude) / 180) * canvas.height;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
    context.stroke();
  }
  for (let longitude = -180; longitude <= 180; longitude += 30) {
    const x = ((longitude + 180) / 360) * canvas.width;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, canvas.height);
    context.stroke();
  }

  const regionColors: Record<string, string> = {
    Africa: "#477478",
    Americas: "#657d88",
    Asia: "#7c865e",
    Europe: "#837c98",
    Oceania: "#ad8963"
  };

  for (const feature of features) {
    const isSelected = feature.properties.iso_a3 === selectedIso3;
    context.beginPath();
    for (const polygon of getFeaturePolygons(feature)) {
      for (const ring of polygon) {
        let started = false;
        let previousLongitude: number | null = null;
        for (const point of ring) {
          const longitude = point[0] ?? 0;
          const latitude = point[1] ?? 0;
          const x = ((longitude + 180) / 360) * canvas.width;
          const y = ((90 - latitude) / 180) * canvas.height;
          if (!started || (previousLongitude !== null && Math.abs(longitude - previousLongitude) > 180)) {
            if (started) context.closePath();
            context.moveTo(x, y);
            started = true;
          } else {
            context.lineTo(x, y);
          }
          previousLongitude = longitude;
        }
        if (started) context.closePath();
      }
    }
    context.fillStyle = isSelected
      ? "#d9ad67"
      : regionColors[feature.properties.region ?? ""] ?? "#62736e";
    context.strokeStyle = isSelected ? "#ffe0a2" : "rgba(8, 24, 34, 0.95)";
    context.lineWidth = isSelected ? 2.2 : 1;
    context.fill("evenodd");
    context.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function createBorderGeometry(features: readonly WorldFeature[]): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const feature of features) {
    for (const polygon of getFeaturePolygons(feature)) {
      for (const ring of polygon) {
        for (let index = 1; index < ring.length; index += 1) {
          const previous = ring[index - 1];
          const current = ring[index];
          if (!previous || !current) continue;
          const start = vectorFromLonLat(previous[0] ?? 0, previous[1] ?? 0);
          const end = vectorFromLonLat(current[0] ?? 0, current[1] ?? 0);
          positions.push(start.x, start.y, start.z, end.x, end.y, end.z);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function GlobeScene({
  features,
  selectedIso3,
  onSelectCountry,
  rotation,
  zoom
}: WorldGlobeProps) {
  const sphereRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const validFeatures = features?.features ?? [];

  const texture = useMemo(
    () => createEarthTexture(validFeatures, selectedIso3),
    [validFeatures, selectedIso3]
  );
  const borderGeometry = useMemo(
    () => createBorderGeometry(validFeatures),
    [validFeatures]
  );

  useEffect(() => () => {
    texture.dispose();
    borderGeometry.dispose();
  }, [texture, borderGeometry]);

  useEffect(() => {
    camera.position.set(0, 0, zoom);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, zoom]);

  const handleClick = (event: THREE.Event & { point: THREE.Vector3; stopPropagation: () => void }) => {
    event.stopPropagation();
    if (!sphereRef.current || validFeatures.length === 0) return;
    const localPoint = sphereRef.current.worldToLocal(event.point.clone()).normalize();
    const latitude = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(localPoint.y, -1, 1)));
    const longitude = THREE.MathUtils.radToDeg(Math.atan2(localPoint.z, localPoint.x));
    const feature = findFeatureAt(latitude, longitude, validFeatures);
    const iso3 = feature?.properties.iso_a3;
    if (iso3 && iso3 !== "-99") onSelectCountry(iso3);
  };

  return (
    <group rotation={[0.08, rotation, 0]}>
      <mesh ref={sphereRef} onClick={handleClick}>
        <sphereGeometry args={[1, 96, 64]} />
        <meshStandardMaterial map={texture} roughness={0.94} metalness={0.02} />
      </mesh>
      <lineSegments geometry={borderGeometry} renderOrder={2}>
        <lineBasicMaterial color="#d3e2d9" transparent opacity={0.58} depthWrite={false} />
      </lineSegments>
      <mesh scale={1.018}>
        <sphereGeometry args={[1, 64, 48]} />
        <meshBasicMaterial color="#5a9eb2" transparent opacity={0.055} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

export function WorldGlobe(props: WorldGlobeProps) {
  if (!props.features) {
    return (
      <div className="map-loading" role="status">
        <span className="loading-pulse" />
        <strong>Построение глобуса</strong>
        <span>Ожидание географических данных</span>
      </div>
    );
  }

  return (
    <div className="globe-canvas" aria-label="Интерактивный трёхмерный глобус">
      <Canvas
        camera={{ position: [0, 0, props.zoom], fov: 42, near: 0.1, far: 100 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      >
        <color attach="background" args={["#050f18"]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[4, 3, 5]} intensity={1.15} />
        <GlobeScene {...props} />
      </Canvas>
    </div>
  );
}
