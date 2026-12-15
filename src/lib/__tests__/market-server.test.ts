import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/yahoo-cache", () => ({
  fetchYahooQuotesCached: vi.fn(),
  fetchYahooProfileCached: vi.fn(),
  fetchYahooChartCached: vi.fn(),
  fetchYahooSearchCached: vi.fn(),
}));

import { localizeYahooSector } from "@/lib/market-data";
import {
  getBatchQuotesServer,
  getScreenerUniverseServer,
  normalizeYahooDividendYield,
  resetMarketServerCachesForTest,
} from "@/lib/market-server";
import { getIdxUniverseTickers } from "@/lib/idx-universe";
import { fetchYahooProfileCached, fetchYahooQuotesCached } from "@/lib/yahoo-cache";

describe("market-server sector localization & custom quote enrichment", () => {
  it("localizes standard Yahoo Finance sectors into Indonesian labels", () => {
    expect(localizeYahooSector("Financial Services")).toBe("Keuangan");
    expect(localizeYahooSector("Consumer Cyclical")).toBe("Konsumer Siklikal");
    expect(localizeYahooSector("Basic Materials")).toBe("Bahan Baku & Tambang");
    expect(localizeYahooSector("Custom Niche Sector")).toBe("Custom Niche Sector");
    expect(localizeYahooSector("")).toBeUndefined();
  });

  it("enriches custom BEI tickers with localized sector, ROE, and DER from Yahoo profile cache", async () => {
    vi.mocked(fetchYahooQuotesCached).mockResolvedValueOnce([
      {
        symbol: "SIDO.JK",
        shortName: "Industri Jamu Dan Farmasi Sido Muncul",
        regularMarketPrice: 615,
        regularMarketChange: 10,
        regularMarketChangePercent: 1.65,
        regularMarketPreviousClose: 605,
        regularMarketVolume: 48_500_000,
        averageDailyVolume3Month: 22_000_000,
        trailingPE: 16.4,
        priceToBook: 4.8,
        dividendYield: 5.2,
      },
      {
        symbol: "MAPI.JK",
        shortName: "Mitra Adiperkasa Tbk",
        regularMarketPrice: 1420,
        regularMarketChange: -15,
        regularMarketChangePercent: -1.04,
        regularMarketPreviousClose: 1435,
        trailingPE: 11.2,
        priceToBook: 2.1,
      },
    ]);

    vi.mocked(fetchYahooProfileCached).mockImplementation(async (symbol: string) => {
      if (symbol === "SIDO.JK") {
        return { sector: "Healthcare", roe: 29.4, der: 0.14 };
      }
      throw new Error("Profile temporarily unavailable");
    });

    const quotes = await getBatchQuotesServer(["SIDO", "MAPI"]);

    expect(quotes.SIDO).toBeDefined();
    expect(quotes.SIDO.sector).toBe("Kesehatan");
    expect(quotes.SIDO.roe).toBe(29.4);
    expect(quotes.SIDO.der).toBe(0.14);
    expect(quotes.SIDO.volume).toBe(48_500_000);
    expect(quotes.SIDO.avgVolume3M).toBe(22_000_000);

    // Resilience: failed profile lookup should not drop price quotes
    expect(quotes.MAPI).toBeDefined();
    expect(quotes.MAPI.price).toBe(1420);
    expect(quotes.MAPI.roe).toBeUndefined();
    expect(quotes.MAPI.der).toBeUndefined();
  });

  it("enriches curated IDX stocks with live Yahoo ROE/DER instead of freezing static illustrative values", async () => {
    vi.mocked(fetchYahooQuotesCached).mockResolvedValueOnce([
      {
        symbol: "BBCA.JK",
        shortName: "Bank Central Asia Tbk",
        regularMarketPrice: 9100,
        regularMarketChange: 50,
        regularMarketChangePercent: 0.55,
        regularMarketPreviousClose: 9050,
        trailingPE: 19.5,
        priceToBook: 4.1,
        dividendYield: 3.1,
      },
    ]);

    vi.mocked(fetchYahooProfileCached).mockResolvedValueOnce({
      sector: "Financial Services",
      roe: 24.6,
      der: 5.15,
    });

    const quotes = await getBatchQuotesServer(["BBCA"]);
    expect(quotes.BBCA).toBeDefined();
    expect(quotes.BBCA.roe).toBe(24.6);
    expect(quotes.BBCA.der).toBe(5.15);
    expect(quotes.BBCA.sector).toBe("Financials");
  });

  it("normalizes Yahoo dividendYield consistently across percent vs decimal scales", () => {
    expect(normalizeYahooDividendYield({ dividendYield: 5.9 }, 6000)).toBe(5.9);
    expect(
      normalizeYahooDividendYield(
        { dividendYield: 0.059, trailingAnnualDividendRate: 354 },
        6000
      )
    ).toBe(5.9);
    expect(
      normalizeYahooDividendYield({ trailingAnnualDividendYield: 0.048 }, 5000)
    ).toBe(4.8);
    expect(
      normalizeYahooDividendYield({ trailingAnnualDividendRate: 250 }, 5000)
    ).toBe(5);
  });

  it("enriches more than 12 (up to all 45) LQ45 screener tickers with live Yahoo ROE/DER", async () => {
    resetMarketServerCachesForTest();
    const lq45Tickers = getIdxUniverseTickers("lq45");
    expect(lq45Tickers).toHaveLength(45);

    vi.mocked(fetchYahooQuotesCached).mockImplementation(async (symbolsKey: string) => {
      return symbolsKey
        .split(",")
        .filter((s) => s.endsWith(".JK"))
        .map((sym, idx) => ({
          symbol: sym,
          shortName: sym.replace(".JK", ""),
          regularMarketPrice: 2000 + idx * 10,
          regularMarketChange: 25,
          regularMarketChangePercent: 1.25,
          regularMarketPreviousClose: 1975 + idx * 10,
          trailingPE: 12.5,
          priceToBook: 1.8,
          marketCap: 40_000_000_000_000,
        }));
    });

    vi.mocked(fetchYahooProfileCached).mockImplementation(async (symbol: string) => {
      const code = symbol.replace(".JK", "");
      const idx = lq45Tickers.indexOf(code);
      return {
        sector: "Industrials",
        roe: 15.5 + (idx >= 0 ? idx * 0.1 : 0),
        der: 0.45 + (idx >= 0 ? idx * 0.01 : 0),
      };
    });

    const { rows, isFallback } = await getScreenerUniverseServer("lq45", "yahoo");
    expect(isFallback).toBe(false);
    expect(rows).toHaveLength(45);

    const liveRoeRows = rows.filter((r) => r.hasLiveRoe);
    const liveDerRows = rows.filter((r) => r.hasLiveDer);
    expect(liveRoeRows.length).toBeGreaterThan(12);
    expect(liveRoeRows.length).toBe(45);
    expect(liveDerRows.length).toBe(45);
  });

  it("converts USD-denominated EPS and BVPS to IDR consistently without double-converting", async () => {
    resetMarketServerCachesForTest();
    vi.mocked(fetchYahooQuotesCached).mockResolvedValueOnce([
      {
        symbol: "IDR=X",
        regularMarketPrice: 16000,
      },
      {
        symbol: "MEDC.JK",
        shortName: "Medco Energi Internasional Tbk",
        regularMarketPrice: 1200,
        regularMarketChange: 20,
        regularMarketChangePercent: 1.69,
        regularMarketPreviousClose: 1180,
        financialCurrency: "USD",
        epsTrailingTwelveMonths: 0.015, // $0.015 * 16000 = Rp 240 -> P/E 5.0x
        trailingPE: 5.0,
        bookValue: 0.08, // $0.08 * 16000 = Rp 1280 -> PBV 0.9375x
      },
      {
        symbol: "INCO.JK",
        shortName: "Vale Indonesia Tbk",
        regularMarketPrice: 4000,
        regularMarketChange: 0,
        regularMarketChangePercent: 0,
        regularMarketPreviousClose: 4000,
        financialCurrency: "USD",
        // Case where Yahoo already provides EPS in IDR while financialCurrency is USD
        epsTrailingTwelveMonths: 200,
        trailingPE: 20.0,
        bookValue: 0.25, // $0.25 * 16000 = Rp 4000 -> PBV 1.0x
      },
    ]);

    vi.mocked(fetchYahooProfileCached).mockResolvedValue({
      sector: "Energy",
      roe: 18.0,
      der: 1.8,
    });

    const quotes = await getBatchQuotesServer(["MEDC", "INCO"]);
    expect(quotes.MEDC.eps).toBeCloseTo(240, 2);
    expect(quotes.MEDC.bvps).toBeCloseTo(1280, 2);
    expect(quotes.MEDC.peRatio).toBeCloseTo(5.0, 2);
    expect(quotes.MEDC.pbvRatio).toBeCloseTo(1200 / 1280, 4);

    // Must not double-convert INCO EPS that already matches trailingPE in IDR
    expect(quotes.INCO.eps).toBeCloseTo(200, 2);
    expect(quotes.INCO.peRatio).toBeCloseTo(20.0, 2);
    expect(quotes.INCO.bvps).toBeCloseTo(4000, 2);
  });
});
