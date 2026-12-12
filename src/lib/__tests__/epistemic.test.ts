import { describe, expect, it } from "vitest";
import { buildContextSummary } from "@/lib/ai-context";
import {
  createEpistemicMeta,
  formatEpistemicPromptTag,
  nextCanvasEvidenceStatus,
  sanitizeEpistemicMeta,
  toCanvasEvidenceStatus,
} from "@/lib/epistemic";
import { resolveStockFundamentalEpistemic } from "@/lib/market-data";
import { buildLiveMarketBrief, buildMarketQaInsights } from "@/lib/news-brief";
import type { LiveMarketNewsItem } from "@/types/market";

describe("epistemic provenance contracts across modules", () => {
  it("sanitizes EpistemicMeta safely and enforces unobservableReason on not_observable tier", () => {
    const clean = sanitizeEpistemicMeta({
      tier: "not_observable",
      sourceLabel: "Yahoo Finance",
      asOf: "2026-12-12T08:00:00.000Z",
    });
    expect(clean).toBeDefined();
    expect(clean!.tier).toBe("not_observable");
    expect(clean!.unobservableReason).toBeTruthy();

    expect(sanitizeEpistemicMeta({ tier: "invalid_tier" })).toBeUndefined();
    expect(sanitizeEpistemicMeta(null)).toBeUndefined();
  });

  it("maps tiers and cycles Canvas evidence status deterministically", () => {
    expect(toCanvasEvidenceStatus("verified_live")).toBe("verified");
    expect(toCanvasEvidenceStatus("open_feed_event")).toBe("verified");
    expect(toCanvasEvidenceStatus("media_claim")).toBe("claim");
    expect(toCanvasEvidenceStatus("scheduled_catalyst")).toBe("target");

    expect(nextCanvasEvidenceStatus("verified")).toBe("claim");
    expect(nextCanvasEvidenceStatus("claim")).toBe("target");
    expect(nextCanvasEvidenceStatus("target")).toBe("verified");
  });

  it("resolves live, fallback, and not_observable fundamental provenance transparently", () => {
    const partialCustom = resolveStockFundamentalEpistemic({
      ticker: "MAPI",
      isLiveValuation: true,
      hasCuratedBands: false,
      roe: undefined,
      hasLiveRoe: false,
      pbvRatio: 2.1,
      der: undefined,
      hasLiveDer: false,
      dividendYield: 0,
      payoutRatio: undefined,
      hasLivePayout: false,
      hasFinancialHistory: false,
      hasAnalystConsensus: false,
      hasCalendarEvents: false,
    });

    expect(partialCustom.pbv.tier).toBe("verified_live");
    expect(partialCustom.roe.tier).toBe("not_observable");
    expect(partialCustom.roe.unobservableReason).toContain("ROE");
    expect(partialCustom.der.tier).toBe("not_observable");
    expect(partialCustom.financialHistory.tier).toBe("not_observable");
    expect(partialCustom.analystConsensus.tier).toBe("not_observable");

    const curatedLiveFallback = resolveStockFundamentalEpistemic({
      ticker: "BBCA",
      isLiveValuation: true,
      hasCuratedBands: true,
      roe: 21.8,
      hasLiveRoe: false,
      pbvRatio: 4.5,
      der: 4.8,
      hasLiveDer: true,
      dividendYield: 2.8,
      payoutRatio: 65,
      hasLivePayout: false,
      hasFinancialHistory: true,
      hasAnalystConsensus: true,
      hasCalendarEvents: true,
    });

    expect(curatedLiveFallback.roe.tier).toBe("model_estimate");
    expect(curatedLiveFallback.der.tier).toBe("verified_live");
    expect(curatedLiveFallback.calendarEvents.tier).toBe("scheduled_catalyst");
  });

  it("attaches EpistemicMeta to news brief, QA items, and AI context summary", () => {
    const emptyBrief = buildLiveMarketBrief([]);
    expect(emptyBrief.epistemic.tier).toBe("not_observable");
    expect(emptyBrief.epistemic.unobservableReason).toBeTruthy();

    const sampleNews: LiveMarketNewsItem = {
      id: "news-1",
      title: "BBCA Catat Pertumbuhan Kredit 12%",
      link: "https://example.com/bbca",
      publisher: "Kontan",
      publishedAt: "2026-12-12T04:00:00.000Z",
      publishedWib: "12 Des, 11.00 WIB",
      summary: "Kredit korporasi dan konsumer tetap kuat.",
      category: "CORPORATE",
      sentiment: "BULLISH",
      tickers: ["BBCA"],
    };

    const brief = buildLiveMarketBrief([sampleNews]);
    expect(brief.epistemic.tier).toBe("media_claim");
    const qa = buildMarketQaInsights([sampleNews]);
    expect(qa[0].epistemic.tier).toBe("media_claim");

    const tag = formatEpistemicPromptTag(
      createEpistemicMeta({
        tier: "verified_live",
        asOf: "2026-12-12T04:00:00.000Z",
        sourceLabel: "Yahoo Finance",
      })
    );
    expect(tag).toContain("Terverifikasi Live");
    expect(tag).toContain("Yahoo Finance");

    const ctxSummary = buildContextSummary({
      mode: "terminal",
      provider: "yahoo",
      stock: {
        ticker: "MAPI",
        name: "Mitra Adiperkasa Tbk",
        sector: "Konsumer Siklikal",
        price: 1420,
        changePercent: -1.0,
        peRatio: 11.2,
        historicalPeMean: 13.5,
        pbvRatio: 2.1,
        dividendYield: 0,
        isLive: true,
        isCurated: false,
      },
    });
    expect(ctxSummary).toContain("[Bukti:");
    expect(ctxSummary).toContain("ROE Tidak Terobservasi");
  });
});
