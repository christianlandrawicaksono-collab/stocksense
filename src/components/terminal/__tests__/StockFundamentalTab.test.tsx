import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { computePiotroskiFScore, evaluateQuantScorecard } from "@/lib/quant-scoring";
import { StockFundamentalTab } from "../StockFundamentalTab";

describe("StockFundamentalTab (Cash Flow, Piotroski F-Score & Epistemic UI)", () => {
  it("renders cash-flow quality metrics, YoY badges, and toggles Ringkas ↔ Detail Institusi for full corporate data", () => {
    const piotroski = computePiotroskiFScore({
      ticker: "ASII",
      sector: "Consumer Cyclical",
      isLive: true,
      current: {
        fiscalYear: 2025,
        totalRevenue: 330_000_000_000_000,
        grossProfit: 79_200_000_000_000,
        netIncome: 34_000_000_000_000,
        totalAssets: 450_000_000_000_000,
        currentAssets: 190_000_000_000_000,
        currentLiabilities: 120_000_000_000_000,
        longTermDebt: 40_000_000_000_000,
        shares: 40_480_000_000,
        operatingCashFlow: 42_000_000_000_000,
      },
      prior: {
        fiscalYear: 2024,
        totalRevenue: 310_000_000_000_000,
        grossProfit: 68_200_000_000_000,
        netIncome: 30_000_000_000_000,
        totalAssets: 440_000_000_000_000,
        currentAssets: 170_000_000_000_000,
        currentLiabilities: 125_000_000_000_000,
        longTermDebt: 52_000_000_000_000,
        shares: 40_480_000_000,
        operatingCashFlow: 31_000_000_000_000,
      },
    });

    const scorecard = evaluateQuantScorecard({
      ticker: "ASII",
      sector: "Consumer Cyclical",
      currentPrice: 5100,
      peRatio: 6.1,
      pbvRatio: 0.98,
      eps: 836,
      bvps: 5204,
      roe: 16.2,
      der: 0.65,
      dividendYield: 7.4,
      payoutRatio: 45,
      isLive: true,
      riskFreeRatePct: 6.75,
    });

    render(
      <StockFundamentalTab
        stock={{
          ticker: "ASII",
          sector: "Consumer Cyclical",
          description: "Konglomerasi otomotif, alat berat, dan jasa keuangan Indonesia.",
          roe: 16.2,
          der: 0.65,
          payoutRatio: 45,
          marketCapTrillion: 206.4,
          strengths: ["Neraca kas kuat"],
          risks: ["Siklus komoditas"],
          hasLiveRoe: true,
          hasLiveDer: true,
          hasLivePayout: true,
          financialCurrency: "IDR",
          operatingCashFlow: 42_000_000_000_000,
          freeCashFlow: 24_500_000_000_000,
          netCash: 18_000_000_000_000,
          currentRatio: 1.58,
          evToEbitda: 5.4,
          grossMarginPct: 24.0,
          returnOnAssetsPct: 7.56,
          fcfYieldPct: 11.87,
          accrualRatio: 1.24,
          piotroski,
          financialHistoryAnnual: [
            {
              periodLabel: "FY2024",
              revenue: 310_000_000_000_000,
              netIncome: 30_000_000_000_000,
              netMarginPct: 9.7,
            },
            {
              periodLabel: "FY2025",
              revenue: 330_000_000_000_000,
              netIncome: 34_000_000_000_000,
              netMarginPct: 10.3,
            },
          ],
        }}
        activePrice={5100}
        hasCuratedBands
        isLiveValuation
        activePbv={0.98}
        activeDivYield={7.4}
        quantScorecard={scorecard}
        riskFreeRatePct={6.75}
        defaultRiskFreeRatePct={6.75}
        onChangeRiskFreeRatePct={vi.fn()}
      />
    );

    expect(screen.getByText(/Kualitas Arus Kas & Neraca/i)).toBeTruthy();
    expect(screen.getByText("9/9 · Kuat")).toBeTruthy();
    expect(screen.getByText(/Acuan SUN 10Y/)).toBeTruthy();
    expect(screen.getByText("YoY Rev")).toBeTruthy();

    // Default Ringkas mode keeps individual checklist rows collapsed
    expect(screen.queryByText("Bebas Dilusi Saham Baru")).toBeNull();

    // Toggle to Detail Institusi expands all 9 checklist items
    fireEvent.click(screen.getByRole("tab", { name: "Detail Institusi" }));
    expect(screen.getByText("Bebas Dilusi Saham Baru")).toBeTruthy();
    expect(screen.getByText("Peningkatan Asset Turnover")).toBeTruthy();
  });

  it("handles IDX bank financials honestly with N/A for Current Ratio and Gross Margin COGS", () => {
    const bankPiotroski = computePiotroskiFScore({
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

    const bankScorecard = evaluateQuantScorecard({
      ticker: "BBCA",
      sector: "Financials",
      currentPrice: 9500,
      peRatio: 21.0,
      pbvRatio: 4.4,
      roe: 21.8,
      der: 4.8,
      dividendYield: 2.9,
      payoutRatio: 65,
      isLive: true,
    });

    render(
      <StockFundamentalTab
        stock={{
          ticker: "BBCA",
          sector: "Financials",
          description: "Bank swasta terbesar di Indonesia.",
          roe: 21.8,
          der: 4.8,
          payoutRatio: 65,
          marketCapTrillion: 1170,
          strengths: [],
          risks: [],
          hasLiveRoe: true,
          hasLiveDer: true,
          hasLivePayout: true,
          financialCurrency: "IDR",
          operatingCashFlow: 62_000_000_000_000,
          piotroski: bankPiotroski,
        }}
        activePrice={9500}
        hasCuratedBands
        isLiveValuation
        activePbv={4.4}
        activeDivYield={2.9}
        quantScorecard={bankScorecard}
        riskFreeRatePct={6.75}
        onChangeRiskFreeRatePct={vi.fn()}
      />
    );

    expect(screen.getByText(/Sektor Keuangan \(Non-COGS N\/A\)/i)).toBeTruthy();
    expect(screen.getByText("7/7 · Kuat")).toBeTruthy();
    expect(screen.getByText("Current Ratio: N/A")).toBeTruthy();
    expect(screen.getByText("Gross Margin: N/A")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Lihat 9 Kriteria" }));
    expect(
      screen.getByText(/Struktur neraca perbankan\/keuangan tidak memakai Current Ratio/i)
    ).toBeTruthy();
  });

  it("surfaces unobservable cash-flow and Piotroski notice gracefully without NaN", () => {
    const emptyScorecard = evaluateQuantScorecard({
      ticker: "UNOB",
      sector: "Teknologi",
      currentPrice: 75,
      peRatio: 0,
      pbvRatio: 0,
    });

    render(
      <StockFundamentalTab
        stock={{
          ticker: "UNOB",
          sector: "Teknologi",
          description: "Emiten tanpa data arus kas.",
          marketCapTrillion: 0,
          strengths: [],
          risks: [],
        }}
        activePrice={75}
        hasCuratedBands={false}
        isLiveValuation={false}
        activePbv={0}
        activeDivYield={0}
        quantScorecard={emptyScorecard}
        riskFreeRatePct={6.75}
        onChangeRiskFreeRatePct={vi.fn()}
      />
    );

    expect(screen.getByText("Arus Kas & Piotroski F-Score")).toBeTruthy();
    expect(screen.queryByText(/NaN/)).toBeNull();
  });
});
