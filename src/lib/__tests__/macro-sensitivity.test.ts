import { describe, expect, it } from "vitest";
import { evaluateMacroSectorMatrix, getSectorMacroContext } from "../macro-sensitivity";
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
});
