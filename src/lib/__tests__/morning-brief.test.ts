import { describe, expect, it } from "vitest";
import { buildMorningIdxDigest, buildWatchlistCatalystGroups } from "@/lib/morning-brief";
import type { IdxCatalystEvent } from "@/lib/catalyst-ledger";
import type { MarketQuote } from "@/lib/market-data";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

const SAMPLE_MACRO: MarketTickerItem[] = [
  { symbol: "IHSG", name: "IHSG", value: "7.420,15", change: 0.85, isPositive: true },
  { symbol: "USD/IDR", name: "USD/IDR", value: "15.820", change: -0.45, isPositive: false },
  { symbol: "S&P 500", name: "S&P 500", value: "6.050,10", change: 0.72, isPositive: true },
  { symbol: "BRENT", name: "Brent", value: "$74,20/bbl", change: 1.15, isPositive: true },
];

const SAMPLE_NEWS: LiveMarketNewsItem[] = [
  {
    id: "mb-1",
    title: "BBCA Umumkan Jadwal Dividen Interim Tunai Tahun Buku Berjalan",
    summary: "Perseroan menetapkan jadwal cum-date dividen interim.",
    link: "https://example.com/bbca-div",
    publisher: "CNBC Indonesia",
    publishedAt: "2026-12-11T01:30:00.000Z", // 08:30 WIB
    publishedWib: "11 Des 2026, 08.30 WIB",
    category: "CORPORATE",
    sentiment: "BULLISH",
    tickers: ["BBCA"],
  },
  {
    id: "mb-2",
    title: "BBRI Catat Pertumbuhan Kredit Mikro Kuartal III",
    summary: "Pertumbuhan kredit mikro terjaga positif.",
    link: "https://example.com/bbri-q3",
    publisher: "Kontan",
    publishedAt: "2026-12-11T01:00:00.000Z",
    publishedWib: "11 Des 2026, 08.00 WIB",
    category: "CORPORATE",
    sentiment: "BULLISH",
    tickers: ["BBRI"],
  },
  {
    id: "mb-3",
    title: "Harga Emas Menguat di Tengah Ekspektasi Suku Bunga Global",
    summary: "Sentimen logam mulia mendukung emiten tambang.",
    link: "https://example.com/gold",
    publisher: "ANTARA",
    publishedAt: "2026-12-10T04:00:00.000Z",
    publishedWib: "10 Des 2026, 11.00 WIB",
    category: "COMMODITIES",
    sentiment: "BULLISH",
    tickers: ["ANTM"],
  },
];

const SAMPLE_CATALYSTS: IdxCatalystEvent[] = [
  {
    id: "cat-bbca-div",
    ticker: "BBCA",
    companyName: "Bank Central Asia Tbk",
    kind: "DIVIDEND",
    title: "Ex-Date Dividen BBCA",
    dateIso: "2026-12-14",
    dateLabel: "14 Des 2026",
    summary: "Tanggal ex-dividen interim.",
    epistemic: {
      tier: "verified_live",
      asOf: "2026-12-11T01:00:00.000Z",
      sourceLabel: "Yahoo Finance Calendar",
    },
  },
];

const SAMPLE_QUOTES: Record<string, MarketQuote> = {
  BBCA: {
    ticker: "BBCA",
    name: "Bank Central Asia Tbk",
    price: 9800,
    change: 150,
    changePercent: 1.55,
    previousClose: 9650,
    lastUpdated: "11 Des 2026, 08:15 WIB",
    marketState: "CLOSED",
  },
  BBRI: {
    ticker: "BBRI",
    name: "Bank Rakyat Indonesia Tbk",
    price: 4520,
    change: -40,
    changePercent: -0.88,
    previousClose: 4560,
    lastUpdated: "11 Des 2026, 08:15 WIB",
    marketState: "CLOSED",
  },
};

describe("morning-brief & watchlist catalyst grouping", () => {
  it("builds a pre-open Morning IDX Market Brief digest with RISK_ON tone and copyable text", () => {
    // 2026-12-11 is Friday; 01:15 UTC = 08:15 WIB (Pra-pembukaan)
    const preOpenNow = new Date("2026-12-11T01:15:00.000Z");

    const digest = buildMorningIdxDigest({
      liveNewsItems: SAMPLE_NEWS,
      macroTickers: SAMPLE_MACRO,
      customWatchlist: ["BBCA", "BBRI"],
      quotes: SAMPLE_QUOTES,
      provider: "yahoo",
      watchlistNotes: {
        BBCA: { targetBuyPrice: 9900 },
      },
      catalystEvents: SAMPLE_CATALYSTS,
      now: preOpenNow,
    });

    expect(digest.editionLabel).toBe("Morning Brief Pra-Bursa (WIB)");
    expect(digest.overnightTone).toBe("RISK_ON");
    expect(digest.todayNewsCount).toBe(2);
    expect(digest.themeBullets).toHaveLength(3);
    expect(digest.themeBullets[2]).toContain("BBCA");
    expect(digest.watchlistMovers.map((m) => m.ticker)).toEqual(["BBCA", "BBRI"]);
    expect(digest.watchlistMovers[0].targetStatus).toBe("hit");
    expect(digest.copyText).toContain("[StocksSense — Morning Brief Pra-Bursa (WIB)]");
    expect(digest.copyText).toContain("[Area Beli]");
  });

  it("identifies RISK_OFF tone when macro indicators weaken and news sentiment is bearish", () => {
    const riskOffMacro: MarketTickerItem[] = [
      { symbol: "IHSG", name: "IHSG", value: "7.100,00", change: -1.4, isPositive: false },
      { symbol: "USD/IDR", name: "USD/IDR", value: "16.300", change: 0.65, isPositive: true },
      { symbol: "S&P 500", name: "S&P 500", value: "5.850,00", change: -1.2, isPositive: false },
      { symbol: "VIX", name: "VIX", value: "24,50", change: 8.4, isPositive: true },
    ];
    const bearishNews: LiveMarketNewsItem[] = SAMPLE_NEWS.map((item) => ({
      ...item,
      sentiment: "BEARISH",
    }));

    const digest = buildMorningIdxDigest({
      liveNewsItems: bearishNews,
      macroTickers: riskOffMacro,
      now: new Date("2026-12-11T03:00:00.000Z"), // 10:00 WIB Sesi I
    });

    expect(digest.editionLabel).toBe("Update Pagi Sesi I (WIB)");
    expect(digest.overnightTone).toBe("RISK_OFF");
  });

  it("groups corporate catalysts and matched headlines per watchlist ticker", () => {
    const grouped = buildWatchlistCatalystGroups({
      customWatchlist: ["BBRI", "BBCA"],
      quotes: SAMPLE_QUOTES,
      provider: "yahoo",
      watchlistNotes: { BBCA: { targetBuyPrice: 9900 } },
      liveNewsItems: SAMPLE_NEWS,
      catalystEvents: SAMPLE_CATALYSTS,
      todayWibKey: "2026-12-11",
    });

    expect(grouped.scope).toBe("watchlist");
    expect(grouped.groups).toHaveLength(2);
    // BBCA should rank first (buy hit + calendar dividend + RSS dividend extraction)
    expect(grouped.groups[0].ticker).toBe("BBCA");
    expect(grouped.groups[0].catalysts.map((c) => c.epistemic.tier)).toEqual([
      "media_claim",
      "verified_live",
    ]);
    expect(grouped.groups[0].newsItems).toHaveLength(1);
    expect(grouped.totalMatchedNews).toBe(2);
  });

  it("falls back cleanly to IDX30 preview mode when custom watchlist is empty", () => {
    const preview = buildWatchlistCatalystGroups({
      customWatchlist: [],
      quotes: SAMPLE_QUOTES,
      provider: "illustrative",
      liveNewsItems: SAMPLE_NEWS,
      catalystEvents: SAMPLE_CATALYSTS,
      todayWibKey: "2026-12-11",
    });

    expect(preview.scope).toBe("preview");
    expect(preview.groups.length).toBeGreaterThan(0);
    expect(preview.groups[0].isInWatchlist).toBe(false);
  });
});
