import { describe, expect, it } from "vitest";
import type { MarketHistoryPoint } from "../market-data";
import {
  extractReturnCalibration,
  resolveVerticalCanvasLabelPositions,
  runTimeMachineSimulation,
} from "../time-machine";
import { getIdxTickSize } from "../trading-tools";

function buildDailySeries(count: number, dailyVol: number = 0.014): MarketHistoryPoint[] {
  const points: MarketHistoryPoint[] = [];
  let price = 10000;
  const start = Date.parse("2026-01-05");
  for (let i = 0; i < count; i += 1) {
    const d = new Date(start + i * 86_400_000);
    const shock = Math.sin(i * 1.7) * dailyVol + 0.0004;
    price = Math.max(500, Math.round(price * Math.exp(shock)));
    points.push({
      time: d.toISOString().slice(0, 10),
      open: price,
      high: Math.round(price * 1.01),
      low: Math.round(price * 0.99),
      close: price,
      volume: 1_000_000,
    });
  }
  return points;
}

function buildQuarterlySeries(count: number): MarketHistoryPoint[] {
  const points: MarketHistoryPoint[] = [];
  let price = 6000;
  const start = Date.parse("2022-01-01");
  for (let i = 0; i < count; i += 1) {
    const d = new Date(start + i * 90 * 86_400_000);
    price = Math.round(price * (i % 2 === 0 ? 1.07 : 0.98));
    points.push({
      time: d.toISOString().slice(0, 10),
      open: price,
      high: price,
      low: price,
      close: price,
      volume: 100_000,
    });
  }
  return points;
}

describe("time-machine Monte Carlo & IDX bootstrap engine", () => {
  it("distinguishes daily Yahoo bars from quarterly illustrative bars without exploding volatility", () => {
    const daily = extractReturnCalibration(buildDailySeries(45), "Financials");
    expect(daily.dataSourceKind).toBe("daily_bootstrap");
    expect(daily.dailyLogReturns.length).toBeGreaterThanOrEqual(40);
    expect(daily.annualVol).toBeGreaterThanOrEqual(0.12);
    expect(daily.annualVol).toBeLessThanOrEqual(0.85);

    const quarterly = extractReturnCalibration(buildQuarterlySeries(12), "Financials");
    expect(quarterly.dataSourceKind).toBe("quarterly_calibrated");
    expect(quarterly.dailyLogReturns).toEqual([]);
    expect(quarterly.annualVol).toBeGreaterThan(0.1);
    expect(quarterly.annualVol).toBeLessThan(0.5);

    const prior = extractReturnCalibration([], "Energy");
    expect(prior.dataSourceKind).toBe("sector_prior");
    expect(prior.annualVol).toBeCloseTo(0.36, 2);

    const intradayNumeric: MarketHistoryPoint[] = Array.from({ length: 24 }, (_, idx) => ({
      time: 1_765_000_000 + idx * 900,
      open: 1000,
      high: 1010,
      low: 995,
      close: 1000 + (idx % 3) * 5,
      volume: 10_000,
    }));
    const rejectedIntradayNum = extractReturnCalibration(intradayNumeric, "Energy");
    expect(rejectedIntradayNum.dataSourceKind).toBe("sector_prior");

    const intradayIso: MarketHistoryPoint[] = Array.from({ length: 24 }, (_, idx) => ({
      time: new Date(Date.parse("2026-12-04T02:00:00Z") + idx * 900_000).toISOString(),
      open: 1000,
      high: 1010,
      low: 995,
      close: 1000 + (idx % 3) * 5,
      volume: 10_000,
    }));
    const rejectedIntradayIso = extractReturnCalibration(intradayIso, "Energy");
    expect(rejectedIntradayIso.dataSourceKind).toBe("sector_prior");
  });

  it("snaps Entry/TP/SL to official IDX ticks and conserves outcome probabilities near 100%", () => {
    const sim = runTimeMachineSimulation({
      ticker: "BBCA",
      sector: "Financials",
      entryPrice: 10453,
      takeProfitPrice: 11512,
      stopLossPrice: 9811,
      horizonDays: 20,
      historyPoints: buildDailySeries(60),
      numPaths: 1500,
      seed: 19,
    });

    expect(sim.entryPrice % getIdxTickSize(sim.entryPrice)).toBe(0);
    expect(sim.takeProfitPrice % getIdxTickSize(sim.takeProfitPrice)).toBe(0);
    expect(sim.stopLossPrice % getIdxTickSize(sim.stopLossPrice)).toBe(0);
    expect(sim.takeProfitPrice).toBeGreaterThan(sim.entryPrice);
    expect(sim.stopLossPrice).toBeLessThan(sim.entryPrice);

    const sumPct = sim.tpProbPct + sim.slProbPct + sim.openProbPct;
    expect(sumPct).toBeGreaterThanOrEqual(99.5);
    expect(sumPct).toBeLessThanOrEqual(100.5);

    // Heightfield bounds strictly normalized 0..1 with no NaNs
    for (let i = 0; i < sim.heightField.length; i += 1) {
      expect(Number.isFinite(sim.heightField[i])).toBe(true);
      expect(sim.heightField[i]).toBeGreaterThanOrEqual(0);
      expect(sim.heightField[i]).toBeLessThanOrEqual(1);
    }
    expect(sim.q10FinalPrice).toBeLessThanOrEqual(sim.medianFinalPrice);
    expect(sim.medianFinalPrice).toBeLessThanOrEqual(sim.q90FinalPrice);
  });

  it("produces fewer open scenarios under high volatility and worse Expectancy R under bear_stress", () => {
    const basePts = buildDailySeries(60);
    const normal = runTimeMachineSimulation({
      ticker: "ADRO",
      sector: "Energy",
      entryPrice: 2420,
      takeProfitPrice: 2660,
      stopLossPrice: 2300,
      horizonDays: 25,
      regime: "normal",
      historyPoints: basePts,
      numPaths: 1500,
      seed: 42,
    });

    const highVol = runTimeMachineSimulation({
      ticker: "ADRO",
      sector: "Energy",
      entryPrice: 2420,
      takeProfitPrice: 2660,
      stopLossPrice: 2300,
      horizonDays: 25,
      regime: "high_vol",
      historyPoints: basePts,
      numPaths: 1500,
      seed: 42,
    });

    const stress = runTimeMachineSimulation({
      ticker: "ADRO",
      sector: "Energy",
      entryPrice: 2420,
      takeProfitPrice: 2660,
      stopLossPrice: 2300,
      horizonDays: 25,
      regime: "bear_stress",
      historyPoints: basePts,
      numPaths: 1500,
      seed: 42,
    });

    expect(highVol.annualizedVolPct).toBeGreaterThan(normal.annualizedVolPct);
    expect(highVol.openProbPct).toBeLessThanOrEqual(normal.openProbPct);
    expect(stress.expectedR).toBeLessThan(normal.expectedR);
    expect(stress.slProbPct).toBeGreaterThan(normal.slProbPct);
  });

  it("handles invalid prices and missing history without crashing or returning NaN", () => {
    const safe = runTimeMachineSimulation({
      ticker: "TEST",
      entryPrice: NaN,
      takeProfitPrice: -100,
      stopLossPrice: 999999,
      horizonDays: 15,
      numPaths: 400,
    });

    expect(safe.entryPrice).toBe(1000);
    expect(safe.takeProfitPrice).toBeGreaterThan(safe.entryPrice);
    expect(safe.stopLossPrice).toBeLessThan(safe.entryPrice);
    expect(Number.isFinite(safe.expectedR)).toBe(true);
    expect(Number.isFinite(safe.medianFinalPrice)).toBe(true);
  });

  it("separates nearby vertical canvas axis labels within clamped bounds", () => {
    const resolved = resolveVerticalCanvasLabelPositions(
      [
        { id: "tp", targetY: 8 },
        { id: "sl", targetY: 14 },
      ],
      { minY: 14, maxY: 180, minGapPx: 14 }
    );
    expect(resolved.tp).toBeGreaterThanOrEqual(14);
    expect(resolved.sl - resolved.tp).toBeGreaterThanOrEqual(14);
  });
});
