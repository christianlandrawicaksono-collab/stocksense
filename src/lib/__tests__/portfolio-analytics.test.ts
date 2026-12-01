import { describe, expect, it } from "vitest";
import {
  createDefaultPaperPortfolio,
  evaluatePaperPortfolio,
  executePaperBuy,
  executePaperSell,
} from "../paper-trading";
import { computePaperPortfolioAnalytics } from "../portfolio-analytics";

describe("portfolio-analytics engine", () => {
  it("handles default empty portfolio with 100% cash and null closed-trade KPIs", () => {
    const state = createDefaultPaperPortfolio();
    const evaluated = evaluatePaperPortfolio(state, {});
    const analytics = computePaperPortfolioAnalytics(state, evaluated);

    expect(analytics.equityCurve).toHaveLength(1);
    expect(analytics.equityCurve[0].equityRp).toBe(100_000_000);
    expect(analytics.maxDrawdownPct).toBe(0);
    expect(analytics.winRatePct).toBeNull();
    expect(analytics.profitFactor).toBeNull();
    expect(analytics.isInfiniteProfitFactor).toBe(false);
    expect(analytics.cashPct).toBe(100);
    expect(analytics.investedPct).toBe(0);
    expect(analytics.concentrationWarning).toBeNull();
  });

  it("computes win rate, profit factor, max drawdown, fees, and sector exposure accurately", () => {
    let state = createDefaultPaperPortfolio();

    // Trade 1: Buy 20 lot BBCA @ 10,000 -> Sell @ 11,000 (Win)
    state = executePaperBuy(state, { ticker: "BBCA", price: 10000, lots: 20 }).state;
    state = executePaperSell(state, { ticker: "BBCA", price: 11000, lots: 20 }).state;

    // Trade 2: Buy 30 lot ADRO @ 3,000 -> Sell @ 2,700 (Loss -> creates drawdown)
    state = executePaperBuy(state, { ticker: "ADRO", price: 3000, lots: 30 }).state;
    state = executePaperSell(state, { ticker: "ADRO", price: 2700, lots: 30 }).state;

    // Trade 3: Open large position in BMRI (>50% equity -> triggers sector concentration warning)
    state = executePaperBuy(state, { ticker: "BMRI", price: 6000, lots: 100 }).state;

    const evaluated = evaluatePaperPortfolio(state, { BMRI: 6200 });
    const analytics = computePaperPortfolioAnalytics(state, evaluated);

    expect(analytics.closedTradesCount).toBe(2);
    expect(analytics.winCount).toBe(1);
    expect(analytics.lossCount).toBe(1);
    expect(analytics.winRatePct).toBe(50);
    expect(analytics.profitFactor).not.toBeNull();
    expect(analytics.profitFactor!).toBeGreaterThan(1.5);
    expect(analytics.payoffRatio).not.toBeNull();
    expect(analytics.maxDrawdownPct).toBeGreaterThan(0.5);
    expect(analytics.totalFeesPaidRp).toBeGreaterThan(0);

    // Initial + 5 trades + Live MTM = 7 equity curve points
    expect(analytics.equityCurve).toHaveLength(7);
    expect(analytics.equityCurve[analytics.equityCurve.length - 1].kind).toBe("LIVE_MTM");
    expect(analytics.equityCurve[analytics.equityCurve.length - 1].equityRp).toBe(
      evaluated.totalEquityRp
    );

    // Concentration warning triggered for Financials (> 50% equity)
    expect(analytics.concentrationWarning).toContain("Financials");
    expect(analytics.bestTrade?.ticker).toBe("BBCA");
    expect(analytics.worstTrade?.ticker).toBe("ADRO");
  });

  it("flags infinite profit factor when all closed trades are winners", () => {
    let state = createDefaultPaperPortfolio();
    state = executePaperBuy(state, { ticker: "TLKM", price: 3000, lots: 10 }).state;
    state = executePaperSell(state, { ticker: "TLKM", price: 3300, lots: 10 }).state;

    const evaluated = evaluatePaperPortfolio(state, {});
    const analytics = computePaperPortfolioAnalytics(state, evaluated);

    expect(analytics.winRatePct).toBe(100);
    expect(analytics.isInfiniteProfitFactor).toBe(true);
    expect(analytics.profitFactor).toBeNull();
  });
});
