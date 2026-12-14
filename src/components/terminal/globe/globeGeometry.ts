import * as THREE from "three";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import worldAtlasRaw from "world-atlas/countries-110m.json";
import { latLonToSphereCoords } from "@/lib/globe-math";

export const DEG2RAD = Math.PI / 180;
export const EARTH_RADIUS = 1.0;
export const BASE_CAMERA_Z = 3.15;
export const MOBILE_CAMERA_Z = 3.48;
export const MIN_CAMERA_Z = 2.25;
export const MAX_CAMERA_Z = 4.05;
export const UP_VECTOR = new THREE.Vector3(0, 1, 0);

export function latLonToVector3(
  lat: number,
  lon: number,
  radius: number = EARTH_RADIUS
): THREE.Vector3 {
  const c = latLonToSphereCoords(lat, lon, radius);
  return new THREE.Vector3(c.x, c.y, c.z);
}

export function getTargetRotationForLatLon(
  lat: number,
  lon: number
): { rotX: number; rotY: number } {
  const clampedLat = Math.max(-56, Math.min(56, lat));
  return {
    rotX: clampedLat * DEG2RAD,
    rotY: -(lon + 90) * DEG2RAD,
  };
}

export function shortestAngleDiff(current: number, target: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((target - current + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (diff < -Math.PI) diff += twoPi;
  return diff;
}

let cachedCountryFeatures: Feature<Polygon | MultiPolygon>[] | null = null;

export function extractCountryFeatures(): Feature<Polygon | MultiPolygon>[] {
  if (cachedCountryFeatures) return cachedCountryFeatures;
  const topology = worldAtlasRaw as unknown as Topology<{
    countries: GeometryCollection;
  }>;
  const fc = feature(
    topology,
    topology.objects.countries
  ) as unknown as FeatureCollection<Polygon | MultiPolygon>;
  cachedCountryFeatures = fc.features || [];
  return cachedCountryFeatures;
}

function traceRingOnCanvas(
  ctx: CanvasRenderingContext2D,
  ring: Position[],
  width: number,
  height: number
) {
  if (ring.length < 2) return;
  for (let i = 0; i < ring.length; i += 1) {
    const [lon, lat] = ring[i];
    const x = ((lon + 180) / 360) * width;
    const y = ((90 - lat) / 180) * height;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      const [prevLon] = ring[i - 1];
      if (Math.abs(lon - prevLon) > 180) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
  }
  ctx.closePath();
}

function drawLandMask(
  ctx: CanvasRenderingContext2D,
  features: Feature<Polygon | MultiPolygon>[],
  width: number,
  height: number,
  fillStyle: string,
  strokeStyle?: string
) {
  ctx.beginPath();
  for (const feat of features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      for (const ring of geom.coordinates) traceRingOnCanvas(ctx, ring, width, height);
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        for (const ring of poly) traceRingOnCanvas(ctx, ring, width, height);
      }
    }
  }
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/**
 * Tekstur fallback prosedural instan saat tekstur NASA sedang di-stream.
 */
export function createFallbackTextures(features: Feature<Polygon | MultiPolygon>[]): {
  dayTex: THREE.CanvasTexture;
  nightTex: THREE.CanvasTexture;
  topoTex: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;

  const dayCanvas = document.createElement("canvas");
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dCtx = dayCanvas.getContext("2d")!;
  dCtx.fillStyle = "#0C213D";
  dCtx.fillRect(0, 0, w, h);
  drawLandMask(dCtx, features, w, h, "#273C54", "#3E627A");

  const nightCanvas = document.createElement("canvas");
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nCtx = nightCanvas.getContext("2d")!;
  nCtx.fillStyle = "#000000";
  nCtx.fillRect(0, 0, w, h);

  const topoCanvas = document.createElement("canvas");
  topoCanvas.width = w;
  topoCanvas.height = h;
  const tCtx = topoCanvas.getContext("2d")!;
  tCtx.fillStyle = "#181818";
  tCtx.fillRect(0, 0, w, h);
  drawLandMask(tCtx, features, w, h, "#9A9A9A");

  const dayTex = new THREE.CanvasTexture(dayCanvas);
  dayTex.colorSpace = THREE.SRGBColorSpace;
  const nightTex = new THREE.CanvasTexture(nightCanvas);
  nightTex.colorSpace = THREE.SRGBColorSpace;
  const topoTex = new THREE.CanvasTexture(topoCanvas);

  return { dayTex, nightTex, topoTex };
}

/**
 * Membangun ~5.400 micro-dot benua berbasis Fibonacci Sphere (tanpa penumpukan di kutub)
 * dalam 1 single draw call InstancedMesh ala GitHub / Stripe Globe.
 */
export function buildContinentalDotMatrix(
  features: Feature<Polygon | MultiPolygon>[],
  radius: number
): THREE.InstancedMesh {
  const maskW = 720;
  const maskH = 360;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  const mCtx = maskCanvas.getContext("2d")!;
  mCtx.clearRect(0, 0, maskW, maskH);
  drawLandMask(mCtx, features, maskW, maskH, "#FFFFFF");
  const imgData = mCtx.getImageData(0, 0, maskW, maskH).data;

  const sampleCount = 18500;
  const goldenRatio = (1 + Math.sqrt(5)) / 2;
  const landMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < sampleCount; i += 1) {
    const yNorm = 1 - (2 * (i + 0.5)) / sampleCount;
    const lat = Math.asin(Math.max(-1, Math.min(1, yNorm))) / DEG2RAD;
    const rawLon = ((i / goldenRatio) % 1) * 360 - 180;
    const px = Math.min(maskW - 1, Math.max(0, Math.floor(((rawLon + 180) / 360) * maskW)));
    const py = Math.min(maskH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * maskH)));
    const alpha = imgData[(py * maskW + px) * 4 + 3];

    if (alpha > 110) {
      const pos = latLonToVector3(lat, rawLon, radius);
      dummy.position.copy(pos);
      dummy.lookAt(pos.clone().multiplyScalar(2));
      dummy.updateMatrix();
      landMatrices.push(dummy.matrix.clone());
    }
  }

  const dotGeo = new THREE.CircleGeometry(0.0044, 6);
  const dotMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const instanced = new THREE.InstancedMesh(dotGeo, dotMat, landMatrices.length);
  for (let i = 0; i < landMatrices.length; i += 1) {
    instanced.setMatrixAt(i, landMatrices[i]);
  }
  instanced.instanceMatrix.needsUpdate = true;
  return instanced;
}

export function buildCountryBorderGeometry(
  features: Feature<Polygon | MultiPolygon>[],
  radius: number
): THREE.BufferGeometry {
  const positions: number[] = [];

  const pushRing = (ring: Position[]) => {
    for (let i = 0; i < ring.length - 1; i += 1) {
      const [lonA, latA] = ring[i];
      const [lonB, latB] = ring[i + 1];
      if (Math.abs(lonB - lonA) > 180) continue;
      const a = latLonToVector3(latA, lonA, radius);
      const b = latLonToVector3(latB, lonB, radius);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  };

  for (const feat of features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      for (const ring of geom.coordinates) pushRing(ring);
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        for (const ring of poly) pushRing(ring);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

export function createGreatCircleArcCurve(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): THREE.QuadraticBezierCurve3 {
  const start = latLonToVector3(fromLat, fromLon, EARTH_RADIUS * 1.008);
  const end = latLonToVector3(toLat, toLon, EARTH_RADIUS * 1.008);
  const angle = start.angleTo(end);
  const mid = start.clone().add(end).multiplyScalar(0.5);
  if (mid.lengthSq() < 0.0001) mid.set(0, 1, 0);
  const altitude = EARTH_RADIUS + 0.15 + Math.min(0.42, angle * 0.21);
  mid.normalize().multiplyScalar(altitude);
  return new THREE.QuadraticBezierCurve3(start, mid, end);
}
