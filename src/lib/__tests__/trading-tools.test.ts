import { describe, expect, it } from "vitest";
import {
  computeClassicPivotPoints,
  computeIdxAraArbBounds,
  computeRiskRewardPlan,
  evaluateTechnicalSignals,
  getIdxTickSize,
  IDX_REGULAR_MIN_PRICE,
  snapToIdxTick,
  stepIdxTicks,
} from "../trading-tools";

describe("trading-tools IDX helpers", () => {
  it("computes official IDX price tick sizes across all 5 brackets", () => {
    expect(getIdxTickSize(120)).toBe(1);
    expect(getIdxTickSize(350)).toBe(2);
    expect(getIdxTickSize(1200)).toBe(5);
    expect(getIdxTickSize(3800)).toBe(10);
    expect(getIdxTickSize(6000)).toBe(25);
    expect(snapToIdxTick(6012, "nearest")).toBe(6000);
    expect(stepIdxTicks(5000, -1)).toBe(4990);
    expect(stepIdxTicks(4990, 1)).toBe(5000);
  });

  it("computes IDX ARA/ARB bounds cleanly across price tiers and BEI 2026 regimes", () => {
    // Default regime: regular_asymmetric_7 (SK BEI Kep-00158/BEI/10-2026)
    const bbca = computeIdxAraArbBounds(6000, 6000)!;
    expect(bbca.regime).toBe("regular_asymmetric_7");
    expect(bbca.araPercent).toBe(20);
    expect(bbca.arbPercent).toBe(7);
    expect(bbca.araPrice).toBe(7200);
    // 6000 * 0.93 = 5580 -> snapped ceil to Rp 25 tick fraction above Rp 5000 = 5600
    expect(bbca.arbPrice).toBe(5600);
    expect(bbca.upTicks).toEqual([6025, 6050, 6075]);
    expect(bbca.downTicks).toEqual([5975, 5950, 5925]);

    // Legacy / 15% regime check
    const midTier15 = computeIdxAraArbBounds(1000, 1000, "regular_15")!;
    expect(midTier15.araPercent).toBe(25);
    expect(midTier15.arbPercent).toBe(15);
    expect(midTier15.araPrice).toBe(1250);
    expect(midTier15.arbPrice).toBe(850);

    // Sub-Rp50 minimum Rp1 rules (Kep-00136/BEI/09-2026 & Kep-00158/BEI/10-2026)
    expect(IDX_REGULAR_MIN_PRICE).toBe(1);
    expect(snapToIdxTick(12.4, "nearest")).toBe(12);
    expect(stepIdxTicks(2, -5)).toBe(1);

    const tier1to10 = computeIdxAraArbBounds(8, 8, "regular_asymmetric_7")!;
    expect(tier1to10.araPrice).toBe(9);
    expect(tier1to10.arbPrice).toBe(7);
    expect(tier1to10.isFlatAra).toBe(true);
    expect(tier1to10.isFlatArb).toBe(true);

    const tier11to14 = computeIdxAraArbBounds(12, 12, "regular_asymmetric_7")!;
    expect(tier11to14.araPercent).toBe(35);
    expect(tier11to14.araPrice).toBe(16);
    expect(tier11to14.arbPrice).toBe(11);
    expect(tier11to14.isFlatArb).toBe(true);

    const fca = computeIdxAraArbBounds(100, 100, "fca_10")!;
    expect(fca.araPercent).toBe(10);
    expect(fca.arbPercent).toBe(10);
    expect(fca.araPrice).toBe(110);
    expect(fca.arbPrice).toBe(90);
  });

  it("calculates classic pivot points snapped to IDX ticks", () => {
    const pivots = computeClassicPivotPoints(6100, 5850, 6000)!;
    expect(pivots.pivot).toBe(5975);
    expect(pivots.r1).toBeGreaterThan(pivots.pivot);
    expect(pivots.r2).toBeGreaterThan(pivots.r1);
    expect(pivots.s1).toBeLessThan(pivots.pivot);
    expect(pivots.s2).toBeLessThan(pivots.s1);
  });

  it("evaluates bullish vs bearish technical signals from OHLCV history", () => {
    const uptrend = Array.from({ length: 60 }, (_, idx) => ({
      time: `2026-01-${String((idx % 28) + 1).padStart(2, "0")}`,
      close: 5000 + idx * 25,
    }));
    const bull = evaluateTechnicalSignals({
      currentPrice: 6500,
      historyPoints: uptrend,
      fiftyTwoWeekLow: 4800,
      fiftyTwoWeekHigh: 7200,
    });
    expect(bull.score).toBeGreaterThan(0);
    expect(bull.buyCount).toBeGreaterThan(bull.sellCount);
  });

  it("sizes IDX lots safely according to risk percentage and capital cap", () => {
    const plan = computeRiskRewardPlan({
      capitalRp: 50_000_000,
      riskPercent: 2, // Max risk Rp 1.000.000
      entryPrice: 6000,
      stopLossPrice: 5700, // Risk Rp 300/lbr = Rp 30.000/lot -> 33 lots by risk
      takeProfitPrice: 6750, // Reward Rp 750/lbr -> R:R = 2.5
    });
    expect(plan.isValid).toBe(true);
    expect(plan.rrRatio).toBeCloseTo(2.5, 2);
    expect(plan.recommendedLots).toBe(33);
    expect(plan.actualRiskRp).toBe(990_000);
    expect(plan.potentialProfitRp).toBe(2_475_000);
    expect(plan.qualityLabel).toBe("Ideal");
  });
});
