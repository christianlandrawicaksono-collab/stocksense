import { describe, expect, it } from "vitest";
import {
  computeAccrualRatio,
  computeEarningsYieldSpread,
  computeFcfYieldPct,
  computeGrahamValuation,
  computeJustifiedPbv,
  computePiotroskiFScore,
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

  it("computes full 9/9 Piotroski F-Score for improving non-financial corporates and handles weak cases", () => {
    const strong = computePiotroskiFScore({
      ticker: "ASII",
      sector: "Consumer Cyclical",
      isLive: true,
      current: {
        fiscalYear: 2025,
        totalRevenue: 330_000_000_000_000,
        grossProfit: 79_200_000_000_000, // 24%
        netIncome: 34_000_000_000_000,
        totalAssets: 450_000_000_000_000, // ROA 7.56%, turn 0.733
        currentAssets: 190_000_000_000_000,
        currentLiabilities: 120_000_000_000_000, // CR 1.58x
        longTermDebt: 40_000_000_000_000, // 8.89%
        shares: 40_480_000_000,
        operatingCashFlow: 42_000_000_000_000,
      },
      prior: {
        fiscalYear: 2024,
        totalRevenue: 310_000_000_000_000,
        grossProfit: 68_200_000_000_000, // 22%
        netIncome: 30_000_000_000_000,
        totalAssets: 440_000_000_000_000, // ROA 6.82%, turn 0.705
        currentAssets: 170_000_000_000_000,
        currentLiabilities: 125_000_000_000_000, // CR 1.36x
        longTermDebt: 52_000_000_000_000, // 11.82%
        shares: 40_480_000_000,
        operatingCashFlow: 31_000_000_000_000,
      },
    });

    expect(strong.score).toBe(9);
    expect(strong.observableCount).toBe(9);
    expect(strong.normalizedScorePct).toBe(100);
    expect(strong.band).toBe("Kuat");
    expect(strong.criteria.every((c) => c.status === "pass")).toBe(true);

    const weak = computePiotroskiFScore({
      ticker: "WEAK",
      sector: "Industrials",
      current: {
        totalRevenue: 80_000,
        grossProfit: 12_000, // 15%
        netIncome: -5_000,
        totalAssets: 200_000, // ROA -2.5%, turn 0.4
        currentAssets: 50_000,
        currentLiabilities: 60_000, // CR 0.83
        longTermDebt: 80_000, // 40%
        shares: 1_200_000,
        operatingCashFlow: -8_000,
      },
      prior: {
        totalRevenue: 100_000,
        grossProfit: 22_000, // 22%
        netIncome: 6_000,
        totalAssets: 180_000, // ROA 3.33%, turn 0.556
        currentAssets: 60_000,
        currentLiabilities: 50_000, // CR 1.2
        longTermDebt: 50_000, // 27.8%
        shares: 1_000_000,
        operatingCashFlow: 9_000,
      },
    });

    expect(weak.score).toBe(0);
    expect(weak.observableCount).toBe(9);
    expect(weak.band).toBe("Lemah");
  });

  it("marks Current Ratio and Gross Margin criteria as not_observable for IDX banks without false penalties", () => {
    const bank = computePiotroskiFScore({
      ticker: "BBCA",
      sector: "Financials",
      isLive: true,
      current: {
        totalRevenue: 105_000_000_000_000,
        netIncome: 54_000_000_000_000,
        totalAssets: 1_450_000_000_000_000,
        longTermDebt: 0,
        shares: 123_275_000_000,
        operatingCashFlow: 62_000_000_000_000,
      },
      prior: {
        totalRevenue: 96_000_000_000_000,
        netIncome: 48_000_000_000_000,
        totalAssets: 1_380_000_000_000_000,
        longTermDebt: 0,
        shares: 123_275_000_000,
        operatingCashFlow: 51_000_000_000_000,
      },
    });

    expect(bank.isFinancialSector).toBe(true);
    expect(bank.observableCount).toBe(7);
    expect(bank.score).toBe(7);
    expect(bank.band).toBe("Kuat");
    expect(bank.criteria.find((c) => c.id === "F_DELTA_LIQUID")?.status).toBe("not_observable");
    expect(bank.criteria.find((c) => c.id === "F_DELTA_MARGIN")?.status).toBe("not_observable");

    const empty = computePiotroskiFScore({ ticker: "UNOB", sector: "Energy" });
    expect(empty.observableCount).toBe(0);
    expect(empty.normalizedScorePct).toBeNull();
    expect(empty.band).toBe("Parsial");
    expect(empty.epistemic.tier).toBe("not_observable");
  });

  it("aligns USD-denominated Free Cash Flow via USD/IDR rate before computing FCF Yield and guards Accrual Ratio", () => {
    // $200M * Rp16,000 = Rp3.2T / Rp40T = 8.00%
    expect(
      computeFcfYieldPct({
        freeCashFlow: 200_000_000,
        financialCurrency: "USD",
        usdIdrRate: 16_000,
        marketCapTrillionIdr: 40,
      })
    ).toBeCloseTo(8.0, 2);

    // Must not mix USD FCF with IDR Market Cap when FX rate is absent
    expect(
      computeFcfYieldPct({
        freeCashFlow: 200_000_000,
        financialCurrency: "USD",
        marketCapTrillionIdr: 40,
      })
    ).toBeNull();

    expect(computeAccrualRatio(120, 100)).toBeCloseTo(1.2, 2);
    expect(computeAccrualRatio(120, -20)).toBeNull();
  });
});
