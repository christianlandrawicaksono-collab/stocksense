import { describe, expect, it } from "vitest";
import {
  computeEarningsYieldSpread,
  computeGrahamValuation,
  computeJustifiedPbv,
  evaluateQuantScorecard,
  isFinancialIdxSector,
} from "../quant-scoring";
import { getIdxTickSize } from "../trading-tools";

describe("quant-scoring institutional engine", () => {
  it("computes IDX tick-snapped Graham valuation and Margin of Safety", () => {
    // EPS 450, BVPS 2200 -> sqrt(22.5 * 450 * 2200) = sqrt(22,275,000) ≈ 4719.64 -> tick 10 => 4720
    const res = computeGrahamValuation({
      currentPrice: 3700,
      eps: 450,
      bvps: 2200,
    });
    expect(res).not.toBeNull();
    expect(res!.grahamPrice % getIdxTickSize(res!.grahamPrice)).toBe(0);
    expect(res!.grahamPrice).toBe(4720);
    expect(res!.marginOfSafetyPct).toBeGreaterThan(20);
    expect(res!.tone).toBe("emerald");
  });

  it("returns null Graham valuation for negative or zero earnings/book value", () => {
    expect(computeGrahamValuation({ currentPrice: 1000, eps: -50, bvps: 800 })).toBeNull();
    expect(computeGrahamValuation({ currentPrice: 1000, eps: 100, bvps: 0 })).toBeNull();
    expect(computeGrahamValuation({ currentPrice: NaN, eps: 100, bvps: 800 })).toBeNull();
  });

  it("computes Justified PBV via Gordon Growth ROE model", () => {
    const bank = computeJustifiedPbv({
      roe: 22.5,
      pbvRatio: 2.1,
      payoutRatio: 60,
      isFinancial: true,
    });
    expect(bank).not.toBeNull();
    // ROE 22.5% >> Ke 12% so justified PBV should comfortably exceed 2.1x
    expect(bank!.justifiedPbv).toBeGreaterThan(2.1);
    expect(bank!.discountPct).toBeGreaterThan(0);

    expect(computeJustifiedPbv({ roe: -5, pbvRatio: 1.5 })).toBeNull();
  });

  it("computes Earnings Yield vs Indonesia SUN 10Y spread", () => {
    const cheap = computeEarningsYieldSpread({ peRatio: 8, riskFreeRatePct: 6.75 });
    expect(cheap).not.toBeNull();
    expect(cheap!.earningsYieldPct).toBeCloseTo(12.5, 2);
    expect(cheap!.spreadPct).toBeCloseTo(5.75, 2);
    expect(cheap!.tone).toBe("emerald");

    const pricey = computeEarningsYieldSpread({ peRatio: 30, riskFreeRatePct: 6.75 });
    expect(pricey!.spreadPct).toBeLessThan(0);
    expect(pricey!.tone).toBe("coral");
  });

  it("calibrates DER differently for IDX Financials vs Non-Financials", () => {
    expect(isFinancialIdxSector("Financials")).toBe(true);
    expect(isFinancialIdxSector("Keuangan")).toBe(true);
    expect(isFinancialIdxSector("Energy")).toBe(false);

    // DER 5.6x is healthy for an IDX bank, but high risk for a consumer company
    const bankCard = evaluateQuantScorecard({
      ticker: "BBRI",
      sector: "Financials",
      currentPrice: 4720,
      peRatio: 11.2,
      pbvRatio: 2.2,
      roe: 19.4,
      der: 5.6,
      dividendYield: 7.2,
      payoutRatio: 80,
      historicalPeMean: 14.8,
    });

    const nonBankCard = evaluateQuantScorecard({
      ticker: "TEST",
      sector: "Consumer Staples",
      currentPrice: 4720,
      peRatio: 11.2,
      pbvRatio: 2.2,
      roe: 19.4,
      der: 5.6,
      dividendYield: 7.2,
      payoutRatio: 80,
      historicalPeMean: 14.8,
    });

    const bankLev = bankCard.factors.find((f) => f.id === "leverage")!;
    const nonBankLev = nonBankCard.factors.find((f) => f.id === "leverage")!;
    expect(bankLev.score).toBeGreaterThan(nonBankLev.score);
    expect(bankCard.compositeScore).toBeGreaterThan(70);
    expect(bankCard.coverageCount).toBe(5);
  });

  it("degrades gracefully without fabricating missing metrics for partial custom tickers", () => {
    const partial = evaluateQuantScorecard({
      ticker: "GOTO",
      sector: "Teknologi",
      currentPrice: 75,
      // Negative/missing PE, missing ROE, missing DER, 0% dividend
      peRatio: 0,
      pbvRatio: 1.8,
      dividendYield: 0,
    });

    expect(partial.coverageCount).toBe(1);
    expect(partial.compositeScore).toBeNull();
    expect(partial.grade).toBe("N/A");
    expect(partial.graham).toBeNull();
    expect(partial.justifiedPbv).toBeNull();
    expect(partial.anchorsEpistemic.graham.tier).toBe("not_observable");
    expect(partial.anchorsEpistemic.graham.unobservableReason).toBeTruthy();
    expect(partial.anchorsEpistemic.justifiedPbv.tier).toBe("not_observable");
    const roeFactor = partial.factors.find((f) => f.id === "profitability");
    expect(roeFactor?.available).toBe(false);
    expect(roeFactor?.epistemic?.tier).toBe("not_observable");
  });

  it("recalculates Cost of Equity, Justified PBV, and Earnings Yield Spread when riskFreeRatePct changes", () => {
    const lowRate = evaluateQuantScorecard({
      ticker: "BBCA",
      sector: "Financials",
      currentPrice: 10000,
      peRatio: 20,
      pbvRatio: 4.5,
      roe: 21.8,
      der: 4.8,
      dividendYield: 2.8,
      payoutRatio: 65,
      riskFreeRatePct: 5.5,
    });

    const highRate = evaluateQuantScorecard({
      ticker: "BBCA",
      sector: "Financials",
      currentPrice: 10000,
      peRatio: 20,
      pbvRatio: 4.5,
      roe: 21.8,
      der: 4.8,
      dividendYield: 2.8,
      payoutRatio: 65,
      riskFreeRatePct: 8.5,
    });

    expect(lowRate.justifiedPbv!.costOfEquityPct).toBeCloseTo(10.75, 2);
    expect(highRate.justifiedPbv!.costOfEquityPct).toBeCloseTo(13.75, 2);
    expect(lowRate.justifiedPbv!.justifiedPbv).toBeGreaterThan(highRate.justifiedPbv!.justifiedPbv);
    expect(lowRate.earningsYieldSpread!.spreadPct).toBeGreaterThan(
      highRate.earningsYieldSpread!.spreadPct
    );
  });
});
