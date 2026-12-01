import { describe, expect, it } from "vitest";
import {
  buildSectorTreemapLayout,
  computeSquarifiedRects,
  getHeatmapCanvasColors,
  hitTestSectorTreemap,
} from "../treemap";
import type { SectorHeatmapGroup } from "../market-overview";

const SAMPLE_GROUPS: SectorHeatmapGroup[] = [
  {
    sector: "Financials",
    totalWeight: 2624.2,
    avgChangePercent: 0.72,
    tiles: [
      {
        ticker: "BBCA",
        name: "Bank Central Asia Tbk",
        price: 10450,
        changePercent: 0.96,
        weightValue: 1288.2,
        peRatio: 23.4,
        isInWatchlist: true,
        targetStatus: "none",
      },
      {
        ticker: "BBRI",
        name: "Bank Rakyat Indonesia Tbk",
        price: 4720,
        changePercent: -0.42,
        weightValue: 715.4,
        peRatio: 11.2,
        isInWatchlist: true,
        targetStatus: "hit",
      },
      {
        ticker: "BMRI",
        name: "Bank Mandiri Tbk",
        price: 6650,
        changePercent: 1.52,
        weightValue: 620.6,
        peRatio: 10.8,
        isInWatchlist: false,
        targetStatus: "none",
      },
    ],
  },
  {
    sector: "Energy",
    totalWeight: 185,
    avgChangePercent: 2.35,
    tiles: [
      {
        ticker: "ADRO",
        name: "Alamtri Resources Tbk",
        price: 2420,
        changePercent: 3.1,
        weightValue: 120,
        peRatio: 5.4,
        isInWatchlist: false,
        targetStatus: "none",
      },
      {
        ticker: "MEDC",
        name: "Medco Energi Internasional Tbk",
        price: 1295,
        changePercent: 1.0,
        weightValue: 65,
        peRatio: 6.2,
        isInWatchlist: false,
        targetStatus: "none",
      },
    ],
  },
];

describe("treemap geometry & canvas helpers", () => {
  it("conserves total area and stays within bounds when squarifying", () => {
    const placed = computeSquarifiedRects(
      [
        { weight: 100, data: "A" },
        { weight: 60, data: "B" },
        { weight: 40, data: "C" },
        { weight: 20, data: "D" },
      ],
      { x: 10, y: 20, w: 400, h: 200 }
    );

    expect(placed).toHaveLength(4);
    const totalPlacedArea = placed.reduce((sum, r) => sum + r.w * r.h, 0);
    expect(totalPlacedArea).toBeCloseTo(400 * 200, 1);

    for (const r of placed) {
      expect(r.x).toBeGreaterThanOrEqual(9.99);
      expect(r.y).toBeGreaterThanOrEqual(19.99);
      expect(r.x + r.w).toBeLessThanOrEqual(410.01);
      expect(r.y + r.h).toBeLessThanOrEqual(220.01);
    }

    // Largest weight must have largest area
    const areaA = placed.find((p) => p.data === "A")!;
    const areaD = placed.find((p) => p.data === "D")!;
    expect(areaA.w * areaA.h).toBeGreaterThan(areaD.w * areaD.h * 4);
  });

  it("handles zero/negative weights and invalid bounds safely", () => {
    expect(computeSquarifiedRects([], { x: 0, y: 0, w: 300, h: 200 })).toEqual([]);
    expect(
      computeSquarifiedRects([{ weight: -10, data: "BAD" }, { weight: NaN, data: "NAN" }], {
        x: 0,
        y: 0,
        w: 300,
        h: 200,
      })
    ).toEqual([]);
    expect(
      computeSquarifiedRects([{ weight: 10, data: "A" }], { x: 0, y: 0, w: 0, h: 200 })
    ).toEqual([]);
  });

  it("builds hierarchical sector treemap and accurately hit-tests tile centers", () => {
    const layout = buildSectorTreemapLayout(SAMPLE_GROUPS, 600, 360);
    expect(layout.groups).toHaveLength(2);
    expect(layout.tiles).toHaveLength(5);

    for (const tileRect of layout.tiles) {
      const cx = tileRect.x + tileRect.w / 2;
      const cy = tileRect.y + tileRect.h / 2;
      const hit = hitTestSectorTreemap(layout, cx, cy);
      expect(hit?.tile.ticker).toBe(tileRect.tile.ticker);
    }

    // Outside canvas returns null
    expect(hitTestSectorTreemap(layout, -5, -5)).toBeNull();
    expect(hitTestSectorTreemap(layout, 9999, 9999)).toBeNull();
    expect(hitTestSectorTreemap(layout, NaN, 50)).toBeNull();
  });

  it("maps bullish, bearish, neutral, and NaN changes to distinct institutional palettes", () => {
    const strongUp = getHeatmapCanvasColors(3.5);
    const strongDown = getHeatmapCanvasColors(-3.5);
    const neutral = getHeatmapCanvasColors(0);
    const invalid = getHeatmapCanvasColors(NaN);

    expect(strongUp.fill).not.toBe(strongDown.fill);
    expect(neutral.fill).not.toBe(strongUp.fill);
    expect(invalid.fill).toBe("#151D2B");
  });
});
