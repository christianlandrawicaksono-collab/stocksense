import { describe, expect, it } from "vitest";
import {
  MACRO_SHOCK_PRESETS,
  computeSunUstSpread,
  evaluateMacroSectorMatrix,
  evaluateMacroShockScenario,
  getSectorMacroContext,
  parseSun10yRateFromTickers,
  simulatePortfolioMacroShock,
} from "../macro-sensitivity";
import type { MarketTickerItem } from "@/types/market";

describe("macro-to-sector transmission model", () => {
  it("flags Energy as Tailwind and Financials as Headwind when USD/IDR, Brent, and Coal surge", () => {
    const macroShock: MarketTickerItem[] = [
      { symbol: "USD/IDR", name: "Kurs USD/IDR", value: "16.400", change: 1.4, isPositive: false },
      { symbol: "US 10Y", name: "US 10Y Yield", value: "4,65%", change: 2.0, isPositive: true },
      { symbol: "DXY", name: "DXY", value: "106,80", change: 1.1, isPositive: true },
      { symbol: "BRENT", name: "Brent Oil", value: "$85.00/bbl", change: 2.8, isPositive: true },
      { symbol: "COAL", name: "Newcastle Coal", value: "$155/t", change: 2.1, isPositive: true },
      { symbol: "GOLD", name: "Gold", value: "$2,700/oz", change: 0.2, isPositive: true },
      { symbol: "S&P 500", name: "S&P 500", value: "5,600", change: -1.1, isPositive: false },
    ];

    const res = evaluateMacroSectorMatrix(macroShock);
    expect(res.activeDriverCount).toBe(7);

    const energy = res.rows.find((r) => r.sectorKey === "Energy")!;
    const financials = res.rows.find((r) => r.sectorKey === "Financials")!;

    expect(energy.signal).toBe("TAILWIND");
    expect(energy.netImpulse).toBeGreaterThan(0.5);

    expect(financials.signal).toBe("HEADWIND");
    expect(financials.netImpulse).toBeLessThan(-0.5);

    expect(res.strongestTailwindSector?.sectorKey).toBe("Energy");
  });

  it("handles empty or partial macro feeds without NaN", () => {
    const emptyRes = evaluateMacroSectorMatrix([]);
    expect(emptyRes.activeDriverCount).toBe(0);
    expect(emptyRes.rows).toHaveLength(6);
    for (const row of emptyRes.rows) {
      expect(Number.isFinite(row.netImpulse)).toBe(true);
      expect(row.signal).toBe("NEUTRAL");
    }
  });

  it("resolves sector macro context for Indonesian and English sector labels", () => {
    const feed: MarketTickerItem[] = [
      { symbol: "GOLD", name: "Emas", value: "$2,800/oz", change: 2.4, isPositive: true },
    ];

    const mining = getSectorMacroContext("Bahan Baku & Tambang", feed);
    expect(mining?.sectorKey).toBe("Materials");
    expect(mining?.signal).toBe("TAILWIND");

    const unknown = getSectorMacroContext("Unknown Sector", feed);
    expect(unknown).toBeNull();
  });

  it("evaluates What-If macro shock presets and stresses portfolio / watchlist holdings", () => {
    const crisis = MACRO_SHOCK_PRESETS.find((p) => p.id === "rupiah_yield_crisis")!;
    const matrix = evaluateMacroShockScenario([], crisis.shocks);
    expect(matrix.activeDriverCount).toBeGreaterThanOrEqual(5);

    const financials = matrix.rows.find((r) => r.sectorKey === "Financials")!;
    const energy = matrix.rows.find((r) => r.sectorKey === "Energy")!;
    expect(financials.signal).toBe("HEADWIND");
    expect(energy.signal).toBe("TAILWIND");

    // Heavy bank portfolio in Paper Trading mode suffers negative impact
    const bankPortImpact = simulatePortfolioMacroShock(
      matrix,
      [
        { ticker: "BBCA", weightPct: 70, valueRp: 70_000_000 },
        { ticker: "ADRO", weightPct: 30, valueRp: 30_000_000 },
      ],
      "paper"
    );
    expect(bankPortImpact.sourceMode).toBe("paper");
    expect(bankPortImpact.estimatedPortfolioImpactPct).toBeLessThan(0);
    expect(bankPortImpact.estimatedImpactRp).not.toBeNull();
    expect(bankPortImpact.mostExposedTicker).toBe("BBCA");
    expect(bankPortImpact.bestHedgeTicker).toBe("ADRO");

    // Empty holdings & unknown sector degrade gracefully
    const emptyRes = simulatePortfolioMacroShock(matrix, [], "watchlist");
    expect(emptyRes.holdings).toHaveLength(0);
    expect(emptyRes.estimatedPortfolioImpactPct).toBe(0);
  });

  it("computes SUN 10Y vs US 10Y yield spread and parses SUN 10Y rate from macro tickers", () => {
    const spread = computeSunUstSpread(6.75, 4.25);
    expect(spread).not.toBeNull();
    expect(spread!.spreadPct).toBeCloseTo(2.5, 2);
    expect(spread!.spreadBps).toBe(250);
    expect(spread!.bpsLabel).toBe("+250 bps");

    expect(computeSunUstSpread(0, 4.25)).toBeNull();
    expect(
      parseSun10yRateFromTickers([
        { symbol: "US 10Y", value: "4,25%" },
        { symbol: "SUN 10Y", value: "6,82%" },
      ])
    ).toBeCloseTo(6.82, 2);
    expect(parseSun10yRateFromTickers([{ symbol: "US 10Y", value: "4,25%" }])).toBeNull();
  });
});
