import { describe, expect, it } from "vitest";
import {
  clusterScreenMarkers,
  computeMarketSpikeHeight,
  computeOffscreenBadgeDirection,
  computeSubsolarPoint,
  computeSunDirectionLocal,
  formatGeoCoordinates,
  haversineKm,
  interpolateGeoWaypoints,
  latLonToSphereCoords,
} from "../globe-math";

describe("globe-math helpers", () => {
  it("projects cardinal lat/lon points accurately to Three.js SphereGeometry space", () => {
    const prime = latLonToSphereCoords(0, 0, 1);
    expect(prime.x).toBeCloseTo(1, 5);
    expect(prime.y).toBeCloseTo(0, 5);
    expect(prime.z).toBeCloseTo(0, 5);

    const northPole = latLonToSphereCoords(90, 0, 1);
    expect(northPole.x).toBeCloseTo(0, 5);
    expect(northPole.y).toBeCloseTo(1, 5);
    expect(northPole.z).toBeCloseTo(0, 5);
  });

  it("places subsolar longitude near 0° at 12:00 UTC and near +105°E at 05:00 UTC (Jakarta midday)", () => {
    const noonUtc = computeSubsolarPoint(new Date("2026-06-21T12:00:00Z"));
    expect(noonUtc.lon).toBeCloseTo(0, 1);
    expect(noonUtc.lat).toBeGreaterThan(22);
    expect(noonUtc.utcTimeLabel).toBe("12:00 UTC");

    const jktNoon = computeSubsolarPoint(new Date("2026-03-21T05:00:00Z"));
    expect(jktNoon.lon).toBeCloseTo(105, 1);

    const sunVec = computeSunDirectionLocal(new Date("2026-06-21T12:00:00Z"));
    const mag = Math.hypot(sunVec.x, sunVec.y, sunVec.z);
    expect(mag).toBeCloseTo(1, 5);
  });

  it("scales 3D market spike height monotonically and highlights selected hubs", () => {
    const low = computeMarketSpikeHeight(0.3, false);
    const high = computeMarketSpikeHeight(3.2, false);
    const selectedHigh = computeMarketSpikeHeight(3.2, true);
    expect(high).toBeGreaterThan(low);
    expect(selectedHigh).toBeGreaterThan(high);
  });

  it("formats geographic coordinates cleanly for HUD display", () => {
    expect(formatGeoCoordinates(-6.2088, 106.8456)).toBe("6.2°S · 106.8°E");
    expect(formatGeoCoordinates(40.7128, -74.006)).toBe("40.7°N · 74.0°W");
  });

  it("computes haversine distances and ocean waypoint interpolation on sphere radius", () => {
    expect(haversineKm(-6.21, 106.85, -6.21, 106.85)).toBeCloseTo(0, 5);
    const jktMorowaliKm = haversineKm(-6.21, 106.85, -2.83, 122.16);
    expect(jktMorowaliKm).toBeGreaterThan(1650);
    expect(jktMorowaliKm).toBeLessThan(1850);

    const pts = interpolateGeoWaypoints(
      [
        { lat: 26.56, lon: 56.25 },
        { lat: 6.2, lon: 78.8 },
        { lat: -6.21, lon: 106.85 },
      ],
      1.0038,
      6
    );
    expect(pts.length).toBe(13);
    for (const p of pts) {
      expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1.0038, 4);
    }
  });

  it("clusters dense screen markers while keeping selected markers standalone", () => {
    const res = clusterScreenMarkers(
      [
        {
          id: "ID",
          x: 200,
          y: 200,
          priority: 10,
          fade: 1,
          isSelected: true,
          label: "ID",
          secondaryText: "+0,6%",
          clusterCategory: "market",
        },
        {
          id: "SG",
          x: 215,
          y: 205,
          priority: 4,
          fade: 1,
          isSelected: false,
          label: "SG",
          secondaryText: "-0,2%",
          clusterCategory: "market",
        },
        {
          id: "hub:cikarang",
          x: 204,
          y: 204,
          priority: 3,
          fade: 1,
          isSelected: false,
          label: "Cikarang DC",
          secondaryText: "DCII/TLKM",
          clusterCategory: "physical",
        },
        {
          id: "hub:batam",
          x: 222,
          y: 218,
          priority: 2,
          fade: 1,
          isSelected: false,
          label: "Batam DC",
          secondaryText: "DCII/ISAT",
          clusterCategory: "physical",
        },
      ],
      { thresholdPx: 50, minDx: 78, minDy: 24, separationPasses: 4 }
    );

    const selected = res.find((item) => item.primary.id === "ID");
    expect(selected).toBeDefined();
    expect(selected?.isCluster).toBe(false);

    const physCluster = res.find((item) => item.isCluster);
    expect(physCluster).toBeDefined();
    expect(physCluster?.members).toHaveLength(2);
    expect(physCluster?.secondaryText).toBe("2 titik");
  });

  it("maps 2D edge offsets to 8-way off-screen directional glyphs and separates wide pills", () => {
    expect(computeOffscreenBadgeDirection(-1, -1)).toBe("↖");
    expect(computeOffscreenBadgeDirection(1, 0)).toBe("→");
    expect(computeOffscreenBadgeDirection(0, 1)).toBe("↓");

    const wide = clusterScreenMarkers(
      [
        {
          id: "hub:sumbawa",
          x: 300,
          y: 260,
          priority: 4,
          fade: 1,
          isSelected: false,
          label: "Sumbawa-Gresik",
          secondaryText: "AMMN/ANTM",
          clusterCategory: "physical",
        },
        {
          id: "ev:bmkg:1",
          x: 315,
          y: 264,
          priority: 7,
          fade: 1,
          isSelected: false,
          label: "Gempa NTB",
          secondaryText: "M 5.3 · 10 km",
          clusterCategory: "event",
        },
      ],
      {
        thresholdPx: 40,
        minDy: 26,
        separationPasses: 8,
        useEstimatedWidths: true,
        bounds: { minX: 16, maxX: 640, minY: 46, maxY: 500 },
      }
    );
    expect(wide).toHaveLength(2);
    const dy = Math.abs(wide[0].y - wide[1].y);
    const dx = Math.abs(wide[0].x - wide[1].x);
    expect(dy >= 24 || dx >= 140).toBe(true);
  });
});
