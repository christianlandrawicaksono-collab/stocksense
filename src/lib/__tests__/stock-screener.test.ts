import { describe, expect, it } from "vitest";
import {
  IDX_LQ45_UNIVERSE,
  IDX_THEMATIC_BASKETS,
  IDX_UNIVERSE_BY_TICKER,
  getIdxUniverseEntries,
  getIdxUniverseTickers,
} from "@/lib/idx-universe";
import {
  DEFAULT_SCREENER_FILTERS,
  applyScreenerPreset,
  buildScreenerQuadrantPoints,
  buildScreenerRow,
  filterAndSortScreenerRows,
  filterNonCollidingTicks,
  getScreenerSectors,
  resolveScreenerLabelPlacements,
  type ScreenerStockRow,
} from "@/lib/stock-screener";

function buildUniverseFixtureRows(): ScreenerStockRow[] {
  return IDX_LQ45_UNIVERSE.map((entry) =>
    buildScreenerRow({
      ticker: entry.ticker,
      name: entry.name,
      sector: entry.sector,
      inIdx30: entry.inIdx30,
      price: entry.fallback.price,
      changePercent: entry.fallback.changePercent,
      marketCapTrillion: entry.fallback.marketCapTrillion,
      peRatio: entry.fallback.peRatio,
      pbvRatio: entry.fallback.pbvRatio,
      roe: entry.fallback.roe,
      der: entry.fallback.der,
      dividendYield: entry.fallback.dividendYield,
      isLive: false,
    })
  );
}

describe("IDX30 / LQ45 Universe Catalog", () => {
  it("contains exactly 30 IDX30 stocks and 45 unique LQ45 stocks with valid 4-letter tickers", () => {
    const idx30 = getIdxUniverseEntries("idx30");
    const lq45 = getIdxUniverseEntries("lq45");
    expect(idx30).toHaveLength(30);
    expect(lq45).toHaveLength(45);

    const tickers = getIdxUniverseTickers("lq45");
    expect(new Set(tickers).size).toBe(45);
    for (const ticker of tickers) {
      expect(ticker).toMatch(/^[A-Z]{4}$/);
    }
  });
});

describe("Quantitative Stock Screener Engine", () => {
  const allRows = buildUniverseFixtureRows();

  it("handles missing/zero P/E cleanly without fabricating Graham MoS", () => {
    const gotoRow = allRows.find((r) => r.ticker === "GOTO");
    expect(gotoRow).toBeDefined();
    expect(gotoRow?.peRatio).toBeUndefined();
    expect(gotoRow?.grahamPrice).toBeUndefined();
    expect(gotoRow?.grahamMosPct).toBeUndefined();
  });

  it("filters accurately using the Undervalued Quality preset", () => {
    const filters = applyScreenerPreset(DEFAULT_SCREENER_FILTERS, "undervalued_quality");
    const results = filterAndSortScreenerRows(allRows, filters);

    expect(results.length).toBeGreaterThan(5);
    for (const row of results) {
      expect(row.peRatio).toBeDefined();
      expect(row.peRatio!).toBeLessThanOrEqual(16);
      expect(row.roe).toBeDefined();
      expect(row.roe!).toBeGreaterThanOrEqual(14);
      expect(row.quantScore).not.toBeNull();
      expect(row.quantScore!).toBeGreaterThanOrEqual(65);
    }
  });

  it("filters High Dividend stocks and sorts descending by dividendYield with nulls last", () => {
    const filters = applyScreenerPreset(DEFAULT_SCREENER_FILTERS, "high_dividend");
    const results = filterAndSortScreenerRows(allRows, filters);

    expect(results.length).toBeGreaterThan(5);
    for (let i = 1; i < results.length; i += 1) {
      expect(results[i - 1].dividendYield!).toBeGreaterThanOrEqual(results[i].dividendYield!);
    }
    expect(results[0].dividendYield!).toBeGreaterThanOrEqual(5);
  });

  it("filters Graham MoS preset strictly to >= 10% margin of safety", () => {
    const filters = applyScreenerPreset(DEFAULT_SCREENER_FILTERS, "graham_mos");
    const results = filterAndSortScreenerRows(allRows, filters);

    expect(results.length).toBeGreaterThan(3);
    for (const row of results) {
      expect(row.grahamMosPct!).toBeGreaterThanOrEqual(10);
      expect(row.pbvRatio!).toBeLessThanOrEqual(2.5);
    }
  });

  it("extracts sorted unique sectors list", () => {
    const sectors = getScreenerSectors(allRows);
    expect(sectors.length).toBeGreaterThanOrEqual(7);
    expect(sectors).toContain("Keuangan");
    expect(sectors).toContain("Energi");
  });

  it("builds normalized 4-quadrant scatter points for both PE-vs-ROE and MoS-vs-Quant axes", () => {
    const peRoe = buildScreenerQuadrantPoints(allRows, "pe_vs_roe");
    expect(peRoe.points.length).toBeGreaterThan(35);
    expect(peRoe.omittedCount).toBeGreaterThan(0); // GOTO & MDKA & ARTO have 0 P/E
    for (const pt of peRoe.points) {
      expect(pt.xPct).toBeGreaterThanOrEqual(0);
      expect(pt.xPct).toBeLessThanOrEqual(100);
      expect(pt.yPct).toBeGreaterThanOrEqual(0);
      expect(pt.yPct).toBeLessThanOrEqual(100);
    }

    const bmriPt = peRoe.points.find((p) => p.ticker === "BMRI");
    expect(bmriPt?.quadrant).toBe("undervalued_quality");

    const bbcaPt = peRoe.points.find((p) => p.ticker === "BBCA");
    expect(bbcaPt?.quadrant).toBe("premium_quality");

    const mosQuant = buildScreenerQuadrantPoints(allRows, "mos_vs_quant");
    expect(mosQuant.points.length).toBeGreaterThan(35);
    expect(mosQuant.xMidPct).toBe(50);
  });

  it("places scatter bubble labels and axis ticks without overlapping collisions", () => {
    const tightPoints = buildScreenerQuadrantPoints(allRows, "pe_vs_roe").points.slice(0, 6);
    const clustered = tightPoints.map((pt, idx) => ({
      ...pt,
      xPct: 35 + (idx % 2) * 1.2,
      yPct: 55 + Math.floor(idx / 2) * 1.5,
    }));
    const permanent = new Set(clustered.map((p) => p.ticker));

    const placements = resolveScreenerLabelPlacements(clustered, {
      left: 48,
      top: 22,
      plotW: 574,
      plotH: 220,
      permanentTickers: permanent,
      inspectedTicker: clustered[0].ticker,
      selectedTicker: clustered[1].ticker,
    });

    expect(placements.has(clustered[0].ticker)).toBe(true);
    expect(placements.has(clustered[1].ticker)).toBe(true);
    const toBox = (p: { ticker: string; x: number; y: number; textAnchor: "middle" | "start" | "end" }) => {
      const w = p.ticker.length * 6.4 + 8;
      const left =
        p.textAnchor === "middle"
          ? p.x - w / 2
          : p.textAnchor === "start"
          ? p.x
          : p.x - w;
      return { left, right: left + w, top: p.y - 11, bottom: p.y };
    };
    const boxes = Array.from(placements.values()).map(toBox);
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const overlaps = !(
          boxes[i].right < boxes[j].left ||
          boxes[i].left > boxes[j].right ||
          boxes[i].bottom < boxes[j].top ||
          boxes[i].top > boxes[j].bottom
        );
        expect(overlaps).toBe(false);
      }
    }

    const ticks = filterNonCollidingTicks(
      [
        { pct: 0, label: "0" },
        { pct: 2, label: "2" },
        { pct: 50, label: "50" },
      ],
      500,
      40
    );
    expect(ticks.map((t) => t.label)).toEqual(["0", "50"]);
  });

  it("defines 5 valid IDX thematic baskets and filters screener rows by thematicBasket", () => {
    expect(IDX_THEMATIC_BASKETS).toHaveLength(5);
    for (const basket of IDX_THEMATIC_BASKETS) {
      expect(basket.tickers.length).toBeGreaterThanOrEqual(5);
      for (const ticker of basket.tickers) {
        expect(IDX_UNIVERSE_BY_TICKER.has(ticker)).toBe(true);
      }
    }

    const filtered = filterAndSortScreenerRows(allRows, {
      ...DEFAULT_SCREENER_FILTERS,
      thematicBasket: "hilirisasi_mineral",
    });
    expect(filtered.map((r) => r.ticker).sort()).toEqual([
      "AMMN",
      "ANTM",
      "INCO",
      "MBMA",
      "MDKA",
      "UNTR",
    ]);
  });
});
