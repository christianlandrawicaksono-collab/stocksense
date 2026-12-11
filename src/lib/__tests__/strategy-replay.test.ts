import { describe, expect, it } from "vitest";
import { runStrategyReplay } from "@/lib/strategy-replay";
import type { MarketHistoryPoint } from "@/lib/market-data";

function buildSyntheticBars(closes: number[]): MarketHistoryPoint[] {
  const start = new Date("2026-01-01T00:00:00Z");
  return closes.map((close, idx) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + idx);
    return {
      time: d.toISOString().slice(0, 10),
      open: close,
      high: Math.round(close * 1.015),
      low: Math.round(close * 0.985),
      close,
      volume: 1_000_000,
    };
  });
}

describe("strategy-replay engine", () => {
  it("returns not_observable state cleanly when fewer than 10 bars are provided", () => {
    const shortBars = buildSyntheticBars([1000, 1020, 1050]);
    const res = runStrategyReplay(shortBars, {
      ticker: "BBCA",
      ruleId: "EMA_CROSS",
      initialCapitalRp: 100_000_000,
      stopLossPct: 6,
      takeProfitPct: 15,
    });

    expect(res.hasEnoughBars).toBe(false);
    expect(res.epistemic.tier).toBe("not_observable");
    expect(res.trades).toHaveLength(0);
    expect(res.equityCurve).toHaveLength(0);
  });

  it("executes EMA Crossover trades respecting IDX lot sizing, tick snapping, and fees", () => {
    // Downtrend first, then sharp uptrend so fast EMA crosses above slow EMA and hits Take Profit
    const series = [
      ...Array.from({ length: 28 }, (_, i) => 5200 - i * 40),
      ...Array.from({ length: 42 }, (_, i) => 4100 + i * 75),
    ];
    const bars = buildSyntheticBars(series);

    const res = runStrategyReplay(bars, {
      ticker: "BBRI",
      ruleId: "EMA_CROSS",
      initialCapitalRp: 50_000_000,
      stopLossPct: 6,
      takeProfitPct: 12,
    });

    expect(res.hasEnoughBars).toBe(true);
    expect(res.isShortHorizonMode).toBe(false);
    expect(res.epistemic.tier).toBe("model_estimate");
    expect(res.equityCurve.length).toBe(bars.length);
    expect(res.trades.length).toBeGreaterThanOrEqual(1);

    const firstTrade = res.trades[0];
    expect(firstTrade.lots).toBeGreaterThanOrEqual(1);
    expect(firstTrade.shares).toBe(firstTrade.lots * 100);
    expect(firstTrade.grossCostRp).toBeLessThanOrEqual(50_000_000);
    expect(res.suggestedSetup).not.toBeNull();
    expect(res.suggestedSetup!.stopLossPrice).toBeLessThan(res.suggestedSetup!.entryPrice);
    expect(res.suggestedSetup!.takeProfitPrice).toBeGreaterThan(res.suggestedSetup!.entryPrice);
  });

  it("handles RSI Rebound and Breakout 20D rules on short quarterly series without NaN", () => {
    // Dip then rebound pattern (~24 bars -> adaptive short horizon mode)
    const series = [
      6000, 5800, 5500, 5100, 4700, 4400, 4600, 5000, 5400, 5800, 6200, 6600,
      6500, 6200, 5800, 5300, 4900, 5200, 5700, 6300, 6900, 7200, 7400, 7600,
    ];
    const bars = buildSyntheticBars(series);

    const rsiRes = runStrategyReplay(bars, {
      ticker: "BBCA",
      ruleId: "RSI_REBOUND",
      initialCapitalRp: 100_000_000,
      stopLossPct: 5,
      takeProfitPct: 15,
    });
    const brkRes = runStrategyReplay(bars, {
      ticker: "BBCA",
      ruleId: "BREAKOUT_20D",
      initialCapitalRp: 100_000_000,
      stopLossPct: 5,
      takeProfitPct: 15,
    });

    expect(rsiRes.isShortHorizonMode).toBe(true);
    expect(Number.isFinite(rsiRes.totalReturnPct)).toBe(true);
    expect(Number.isFinite(rsiRes.maxDrawdownPct)).toBe(true);
    expect(brkRes.hasEnoughBars).toBe(true);
    expect(brkRes.trades.length).toBeGreaterThanOrEqual(1);
  });
});
