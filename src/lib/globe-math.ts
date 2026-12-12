/**
 * Pure mathematical helpers for the 3D Orbital Earth Globe:
 * - Real-time UTC solar subsolar coordinates & 3D directional vector for Day/Night Terminator
 * - Spherical lat/lon projection matching Three.js SphereGeometry equirectangular UV
 * - Market spike height normalization and coordinate formatting
 */

const DEG2RAD = Math.PI / 180;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SubsolarPoint {
  lat: number;
  lon: number;
  utcTimeLabel: string;
}

/**
 * Projects geographic (lat, lon) onto a 3D sphere of given radius matching Three.js SphereGeometry UV.
 */
export function latLonToSphereCoords(lat: number, lon: number, radius: number = 1): Vec3 {
  const phi = (lon + 180) * DEG2RAD;
  const theta = (90 - lat) * DEG2RAD;
  const sinTheta = Math.sin(theta);
  return {
    x: -radius * sinTheta * Math.cos(phi),
    y: radius * Math.cos(theta),
    z: radius * sinTheta * Math.sin(phi),
  };
}

/**
 * Computes approximate real-time subsolar point (where the Sun is directly overhead)
 * from a UTC Date for the GLSL Day/Night Terminator shader.
 */
export function computeSubsolarPoint(date: Date = new Date()): SubsolarPoint {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - startOfYear) / 86_400_000);

  // Solar declination approximation (-23.44° at Dec solstice to +23.44° at Jun solstice)
  const declinationDeg = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));

  // Subsolar longitude: 0° at 12:00 UTC, moving westward 15° per hour
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let lonDeg = (12 - utcHours) * 15;
  while (lonDeg > 180) lonDeg -= 360;
  while (lonDeg < -180) lonDeg += 360;

  const pad = (n: number) => String(n).padStart(2, "0");
  const utcTimeLabel = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;

  return {
    lat: declinationDeg,
    lon: lonDeg,
    utcTimeLabel,
  };
}

/**
 * Returns the normalized 3D sun direction vector in globe-local space.
 */
export function computeSunDirectionLocal(date: Date = new Date()): Vec3 {
  const subsolar = computeSubsolarPoint(date);
  return latLonToSphereCoords(subsolar.lat, subsolar.lon, 1);
}

/**
 * Scales a daily index percent change into a balanced 3D market spike height.
 */
export function computeMarketSpikeHeight(changePercent: number, isSelected: boolean): number {
  const absPct = Math.min(6, Math.abs(Number.isFinite(changePercent) ? changePercent : 0));
  const base = 0.032 + absPct * 0.014;
  return isSelected ? base + 0.022 : base;
}

/**
 * Formats geographic coordinates for the telemetry HUD (e.g., "6.2°S · 106.8°E").
 */
export function formatGeoCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? "N" : "S";
  const lonDir = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(1)}°${latDir} · ${Math.abs(lon).toFixed(1)}°${lonDir}`;
}

export interface GeoPoint {
  lat: number;
  lon: number;
}

/**
 * Great-circle distance between two (lat, lon) coordinates in kilometers.
 */
export function haversineKm(latA: number, lonA: number, latB: number, lonB: number): number {
  const R = 6371;
  const dLat = (latB - latA) * DEG2RAD;
  const dLon = (lonB - lonA) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(latA * DEG2RAD) *
      Math.cos(latB * DEG2RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return R * c;
}

/**
 * Interpolates spherical surface 3D points along ordered geographic waypoints
 * so maritime/commodity corridor splines hug ocean lanes without slicing through land.
 */
export function interpolateGeoWaypoints(
  waypoints: readonly GeoPoint[],
  radius: number = 1.0038,
  samplesPerSegment: number = 10
): Vec3[] {
  if (waypoints.length === 0) return [];
  if (waypoints.length === 1) {
    return [latLonToSphereCoords(waypoints[0].lat, waypoints[0].lon, radius)];
  }

  const out: Vec3[] = [];
  const segCount = Math.max(2, samplesPerSegment);

  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = latLonToSphereCoords(waypoints[i].lat, waypoints[i].lon, 1);
    const b = latLonToSphereCoords(waypoints[i + 1].lat, waypoints[i + 1].lon, 1);
    const startIdx = i === 0 ? 0 : 1;

    for (let s = startIdx; s <= segCount; s += 1) {
      const t = s / segCount;
      const vx = a.x + (b.x - a.x) * t;
      const vy = a.y + (b.y - a.y) * t;
      const vz = a.z + (b.z - a.z) * t;
      const len = Math.hypot(vx, vy, vz) || 1;
      out.push({
        x: (vx / len) * radius,
        y: (vy / len) * radius,
        z: (vz / len) * radius,
      });
    }
  }

  return out;
}

export interface ScreenClusterInput {
  id: string;
  x: number;
  y: number;
  priority: number;
  fade: number;
  isSelected?: boolean;
  label: string;
  secondaryText: string;
  clusterCategory?: string;
  estimatedWidth?: number;
  estimatedHeight?: number;
}

export interface ScreenClusterOutput<T extends ScreenClusterInput = ScreenClusterInput> {
  clusterId: string;
  primary: T;
  members: T[];
  isCluster: boolean;
  x: number;
  y: number;
  fade: number;
  label: string;
  secondaryText: string;
  estimatedWidth: number;
  estimatedHeight: number;
}

function estimatePillWidth(label: string, secondaryText: string, explicit?: number): number {
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }
  const chars = label.length + (secondaryText ? secondaryText.length + 1 : 0);
  return Math.max(76, Math.min(210, Math.round(chars * 6.3 + 28)));
}

/**
 * Clusters projected 2D screen-space DOM markers when dense pins sit closer than thresholdPx,
 * while keeping selected markers standalone and separating remaining label boxes cleanly
 * using pill-width-aware 2D collision repulsion.
 */
export function clusterScreenMarkers<T extends ScreenClusterInput>(
  markers: readonly T[],
  options?: {
    thresholdPx?: number;
    minDx?: number;
    minDy?: number;
    separationPasses?: number;
    useEstimatedWidths?: boolean;
    bounds?: {
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
    };
  }
): ScreenClusterOutput<T>[] {
  if (markers.length === 0) return [];

  const thresholdPx = options?.thresholdPx ?? 56;
  const fallbackMinDx = options?.minDx ?? 78;
  const minDy = options?.minDy ?? 24;
  const passes = options?.separationPasses ?? 4;
  const useEstimatedWidths = options?.useEstimatedWidths ?? false;
  const bounds = options?.bounds;

  const sorted = [...markers].sort((a, b) => {
    if (Boolean(a.isSelected) !== Boolean(b.isSelected)) {
      return a.isSelected ? -1 : 1;
    }
    return b.priority - a.priority;
  });

  const clusters: ScreenClusterOutput<T>[] = [];
  const consumed = new Set<string>();

  for (let i = 0; i < sorted.length; i += 1) {
    const seed = sorted[i];
    if (consumed.has(seed.id)) continue;
    consumed.add(seed.id);

    const members: T[] = [seed];
    if (!seed.isSelected && thresholdPx > 0) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const cand = sorted[j];
        if (consumed.has(cand.id) || cand.isSelected) continue;
        if (
          seed.clusterCategory &&
          cand.clusterCategory &&
          seed.clusterCategory !== cand.clusterCategory
        ) {
          continue;
        }
        const dist = Math.hypot(cand.x - seed.x, cand.y - seed.y);
        if (dist <= thresholdPx) {
          consumed.add(cand.id);
          members.push(cand);
        }
      }
    }

    const avgX = members.reduce((sum, m) => sum + m.x, 0) / members.length;
    const avgY = members.reduce((sum, m) => sum + m.y, 0) / members.length;
    const maxFade = members.reduce((best, m) => Math.max(best, m.fade), 0);
    const isCluster = members.length > 1;
    const finalLabel = isCluster ? `${seed.label} +${members.length - 1}` : seed.label;
    const finalSecondary = isCluster ? `${members.length} titik` : seed.secondaryText;

    clusters.push({
      clusterId: isCluster
        ? `cluster:${members.map((m) => m.id).sort().join("+")}`
        : seed.id,
      primary: seed,
      members,
      isCluster,
      x: avgX,
      y: avgY,
      fade: maxFade,
      label: finalLabel,
      secondaryText: finalSecondary,
      estimatedWidth: useEstimatedWidths
        ? estimatePillWidth(finalLabel, finalSecondary, isCluster ? undefined : seed.estimatedWidth)
        : fallbackMinDx,
      estimatedHeight: seed.estimatedHeight ?? minDy,
    });
  }

  for (let pass = 0; pass < passes; pass += 1) {
    for (let i = 0; i < clusters.length; i += 1) {
      for (let j = i + 1; j < clusters.length; j += 1) {
        const a = clusters[i];
        const b = clusters[j];
        const reqDx = useEstimatedWidths
          ? (a.estimatedWidth + b.estimatedWidth) * 0.5 + 8
          : fallbackMinDx;
        const reqDy = useEstimatedWidths
          ? (a.estimatedHeight + b.estimatedHeight) * 0.5 + 4
          : minDy;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = reqDx - Math.abs(dx);
        const overlapY = reqDy - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          const aPinned = Boolean(a.primary.isSelected && !a.isCluster);
          const bPinned = Boolean(b.primary.isSelected && !b.isCluster);
          const pushFactorA = aPinned && !bPinned ? 0 : bPinned && !aPinned ? 1 : 0.5;
          const pushFactorB = 1 - pushFactorA;

          // Prefer vertical separation for stacked labels unless horizontal push is smaller
          if (overlapY <= overlapX * 0.65 || Math.abs(dx) < reqDx * 0.5) {
            const dirY = dy >= 0 ? 1 : -1;
            a.y -= dirY * overlapY * pushFactorA * 0.85;
            b.y += dirY * overlapY * pushFactorB * 0.85;
            if (Math.abs(dx) < reqDx * 0.45) {
              const dirX = dx >= 0 ? 1 : -1;
              a.x -= dirX * 8 * pushFactorA;
              b.x += dirX * 8 * pushFactorB;
            }
          } else {
            const dirX = dx >= 0 ? 1 : -1;
            a.x -= dirX * overlapX * pushFactorA * 0.65;
            b.x += dirX * overlapX * pushFactorB * 0.65;
          }

          if (bounds) {
            const halfA = a.estimatedWidth * 0.5;
            const halfB = b.estimatedWidth * 0.5;
            a.x = Math.max(bounds.minX + halfA, Math.min(bounds.maxX - halfA, a.x));
            b.x = Math.max(bounds.minX + halfB, Math.min(bounds.maxX - halfB, b.x));
            a.y = Math.max(bounds.minY, Math.min(bounds.maxY, a.y));
            b.y = Math.max(bounds.minY, Math.min(bounds.maxY, b.y));
          }
        }
      }
    }
  }

  return clusters;
}

/**
 * Returns an 8-way directional arrow glyph for an off-screen/horizon-occluded target vector.
 */
export function computeOffscreenBadgeDirection(dx: number, dy: number): string {
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return "↗";
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angleDeg >= -22.5 && angleDeg < 22.5) return "→";
  if (angleDeg >= 22.5 && angleDeg < 67.5) return "↘";
  if (angleDeg >= 67.5 && angleDeg < 112.5) return "↓";
  if (angleDeg >= 112.5 && angleDeg < 157.5) return "↙";
  if (angleDeg >= 157.5 || angleDeg < -157.5) return "←";
  if (angleDeg >= -157.5 && angleDeg < -112.5) return "↖";
  if (angleDeg >= -112.5 && angleDeg < -67.5) return "↑";
  return "↗";
}
