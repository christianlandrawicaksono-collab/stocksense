import { describe, expect, it } from "vitest";
import {
  aiAnalyzeRequestSchema,
  MAX_AI_ALLOCATION_SUMMARY_LENGTH,
  MAX_AI_MACRO_TICKERS,
  MAX_AI_WATCHLIST_PEERS,
  newsBriefRequestSchema,
} from "../user-schemas";
import { MAX_CUSTOM_WATCHLIST } from "../watchlist";

function makeTickerCode(index: number): string {
  const c1 = String.fromCharCode(65 + Math.floor(index / 26));
  const c2 = String.fromCharCode(65 + (index % 26));
  return `AA${c1}${c2}`;
}

describe("AI & News Brief Zod boundary schemas", () => {
  it("accepts realistic full client AI context with 24 peers, 15 macro tickers, and multiline allocation summary", () => {
    const watchlistPeers = Array.from({ length: MAX_AI_WATCHLIST_PEERS }, (_, idx) => ({
      ticker: makeTickerCode(idx),
      sector: "Financials",
      price: 5000 + idx * 100,
      changePercent: 1.25,
      peRatio: 12.5,
      pbvRatio: 2.1,
      dividendYield: 4.5,
      isLive: true,
      isInCustomWatchlist: idx < MAX_CUSTOM_WATCHLIST,
    }));

    const macroTickers = Array.from({ length: 15 }, (_, idx) => ({
      symbol: `MAC${idx}`,
      value: `${1000 + idx}`,
      change: 0.5,
    }));

    const allocationSummary = [
      "Modal Rp 100.000.000, teralokasi Rp 95.000.000 (95,0%).",
      "Rincian:",
      ...Array.from({ length: 15 }, (_, idx) => `- ${makeTickerCode(idx)} (Sektor): 5 lot (Rp 5.000.000)`),
    ].join("\n");

    expect(allocationSummary.length).toBeGreaterThan(600);
    expect(allocationSummary.length).toBeLessThanOrEqual(MAX_AI_ALLOCATION_SUMMARY_LENGTH);

    const parsed = aiAnalyzeRequestSchema.safeParse({
      prompt: "Bandingkan alokasi watchlist saya",
      context: {
        mode: "terminal",
        provider: "yahoo",
        customWatchlist: Array.from({ length: MAX_CUSTOM_WATCHLIST }, (_, idx) =>
          makeTickerCode(idx)
        ),
        stock: {
          ticker: "bbca",
          name: "Bank Central Asia\r\nTbk\t",
          sector: "Financials\u0000",
          price: 9250,
          changePercent: 1.2,
          peRatio: 18.4,
          historicalPeMean: 21.8,
          pbvRatio: 3.9,
          dividendYield: 3.1,
          roe: 20.5,
          der: 0.4,
          watchlistNote: "Pantau\narea\nbeli",
          epistemic: {
            tier: "verified_live",
            asOf: "2026-12-24T07:00:00Z",
            sourceLabel: "Yahoo Finance",
          },
        },
        watchlistPeers,
        allocationSummary,
        article: {
          title: "Judul Berita\r\nInject",
          category: "CORPORATE",
          catalyst: "Rilis Laba",
          summary: "Paragraf 1\r\nParagraf 2",
          overallImpact: "Positif",
          link: "https://www.cnbcindonesia.com/market/berita-bbca",
          tickers: ["bbca"],
        },
        macroTickers,
      },
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.context?.stock?.ticker).toBe("BBCA");
      expect(parsed.data.context?.stock?.name).toBe("Bank Central Asia Tbk");
      expect(parsed.data.context?.stock?.sector).toBe("Financials");
      expect(parsed.data.context?.stock?.watchlistNote).toBe("Pantau area beli");
      expect(parsed.data.context?.article?.title).toBe("Judul Berita Inject");
      expect(parsed.data.context?.article?.summary).toBe("Paragraf 1\nParagraf 2");
      expect(parsed.data.context?.article?.tickers).toEqual(["BBCA"]);
      expect(parsed.data.context?.allocationSummary).toContain("\nRincian:\n");
      expect(parsed.data.context?.watchlistPeers).toHaveLength(MAX_AI_WATCHLIST_PEERS);
      expect(parsed.data.context?.macroTickers).toHaveLength(15);
    }
  });

  it("rejects malformed, oversized, or dangerous URLs in aiAnalyzeRequestSchema context", () => {
    expect(
      aiAnalyzeRequestSchema.safeParse({
        prompt: "tes",
        context: {
          stock: {
            ticker: "INVALID",
            name: "Bad",
            sector: "Bank",
            price: 1000,
            changePercent: 0,
            peRatio: 10,
            historicalPeMean: 10,
            pbvRatio: 1,
            dividendYield: 2,
          },
        },
      }).success
    ).toBe(false);

    expect(
      aiAnalyzeRequestSchema.safeParse({
        prompt: "tes",
        context: {
          article: {
            title: "XSS",
            category: "CORPORATE",
            catalyst: "Test",
            summary: "Test",
            overallImpact: "Test",
            link: "javascript:alert(1)",
          },
        },
      }).success
    ).toBe(false);

    expect(
      aiAnalyzeRequestSchema.safeParse({
        prompt: "tes",
        context: {
          allocationSummary: "x".repeat(MAX_AI_ALLOCATION_SUMMARY_LENGTH + 1),
        },
      }).success
    ).toBe(false);

    expect(
      aiAnalyzeRequestSchema.safeParse({
        prompt: "tes",
        context: {
          macroTickers: Array.from({ length: MAX_AI_MACRO_TICKERS + 1 }, (_, idx) => ({
            symbol: `M${idx}`,
            value: "1",
            change: 0,
          })),
        },
      }).success
    ).toBe(false);
  });

  it("validates newsBriefRequestSchema defaults, strips newlines, and rejects bad tickers or XSS links", () => {
    const empty = newsBriefRequestSchema.safeParse({});
    expect(empty.success).toBe(true);
    if (empty.success) {
      expect(empty.data.items).toEqual([]);
      expect(empty.data.macroTickers).toEqual([]);
    }

    const valid = newsBriefRequestSchema.safeParse({
      items: [
        {
          id: "n1",
          title: "IHSG Menguat\r\nSesi Pagi",
          link: "https://example.com/news/1",
          publisher: "Kontan\n",
          tickers: ["bbca", "bmri"],
          sentiment: "BULLISH",
          category: "CORPORATE",
        },
      ],
      macroTickers: Array.from({ length: 15 }, (_, idx) => ({
        symbol: `IDX${idx}\n`,
        name: "Indikator",
        value: `100${idx}\r`,
        change: 1.5,
        isPositive: true,
        isFallback: false,
      })),
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.items[0].title).toBe("IHSG Menguat Sesi Pagi");
      expect(valid.data.items[0].publisher).toBe("Kontan");
      expect(valid.data.items[0].tickers).toEqual(["BBCA", "BMRI"]);
      expect(valid.data.macroTickers[0].symbol).toBe("IDX0");
      expect(valid.data.macroTickers[0].value).toBe("1000");
    }

    expect(
      newsBriefRequestSchema.safeParse({
        items: [{ title: "XSS", link: "javascript:alert(1)" }],
      }).success
    ).toBe(false);

    expect(
      newsBriefRequestSchema.safeParse({
        items: [{ title: "Bad Ticker", tickers: ["INVALID"] }],
      }).success
    ).toBe(false);

    expect(
      newsBriefRequestSchema.safeParse({
        items: Array.from({ length: 13 }, (_, idx) => ({ title: `Berita ${idx}` })),
      }).success
    ).toBe(false);
  });
});
