import { describe, expect, it } from "vitest";
import {
  buildArticleAudioScript,
  buildMorningAudioScript,
  computeStoryTickerDispersion,
  estimateReadingMinutes,
  resolveStoryTransmissionHint,
  sanitizeTextForSpeech,
  selectRegionalPulseBars,
} from "@/lib/news-intelligence";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

const SAMPLE_MACRO: MarketTickerItem[] = [
  { symbol: "IHSG", name: "IHSG", value: "7.350,20", change: 0.85, isPositive: true },
  { symbol: "USD/IDR", name: "Kurs", value: "15.840", change: -0.25, isPositive: true },
  { symbol: "S&P 500", name: "SP500", value: "5.910,00", change: 0.62, isPositive: true },
  { symbol: "US 10Y", name: "UST", value: "4,22%", change: -1.1, isPositive: false },
  { symbol: "DXY", name: "DXY", value: "104,10", change: -0.18, isPositive: false },
  { symbol: "BRENT", name: "Brent", value: "$74,50/bbl", change: 1.9, isPositive: true },
  { symbol: "GOLD", name: "Gold", value: "$2.680/oz", change: 0.45, isPositive: true },
  { symbol: "COPPER", name: "Copper", value: "$4,38/lb", change: 1.25, isPositive: true },
  { symbol: "COAL", name: "Coal", value: "$141/t", change: 0.9, isPositive: true },
  { symbol: "EIDO", name: "EIDO", value: "$21,60", change: 1.05, isPositive: true },
];

describe("news-intelligence pure editorial & audio engine", () => {
  it("computes story ticker 1D dispersion accurately and handles missing quotes cleanly", () => {
    const res = computeStoryTickerDispersion(["BBCA", "BMRI", "UNKNOWN"], {
      BBCA: { price: 10200, changePercent: 1.5 },
      BMRI: { price: 6500, changePercent: -0.5 },
      UNKNOWN: { price: 0, changePercent: 5.0 },
    });

    expect(res.coveredCount).toBe(2);
    expect(res.upCount).toBe(1);
    expect(res.downCount).toBe(1);
    expect(res.avgChangePct).toBeCloseTo(0.5, 2);
    expect(res.topMover).toEqual({ ticker: "BBCA", changePercent: 1.5 });

    const empty = computeStoryTickerDispersion(["BBCA"], undefined);
    expect(empty.coveredCount).toBe(0);
    expect(empty.avgChangePct).toBeNull();
  });

  it("maps news items deterministically to IDX sector/corridor transmission channels", () => {
    const moneter = resolveStoryTransmissionHint({
      title: "Bank Indonesia Pertahankan BI-Rate di Tengah Gejolak DXY",
      summary: "Stabilitas Rupiah dan spread SUN menjadi fokus pasar.",
      category: "MONETARY_CURRENCY",
      tickers: ["BBCA", "BBRI"],
    });
    expect(moneter.channelLabel).toMatch(/Likuiditas|Kurs/);
    expect(moneter.impactedSectors).toContain("Keuangan");

    const komoditas = resolveStoryTransmissionHint({
      title: "Harga Batu Bara & Nikel Menguat",
      summary: "Kenaikan permintaan smelter dorong ekspor mineral.",
      category: "COMMODITIES",
      tickers: ["ANTM", "ADRO"],
    });
    expect(komoditas.channelLabel).toMatch(/Komoditas/);
    expect(komoditas.impactedSectors.length).toBeGreaterThan(0);
  });

  it("estimates reading time and builds clean Indonesian TTS scripts without raw URLs/HTML", () => {
    const estShort = estimateReadingMinutes("IHSG Naik", "Sentimen positif menyokong bank.");
    expect(estShort.minutes).toBe(1);
    expect(estShort.label).toContain("Ringkas");

    const sanitized = sanitizeTextForSpeech(
      "<b>IHSG</b> menguat +1,25% &bull; cek https://example.com/news | BEI pantau USD/IDR -0,30%."
    );
    expect(sanitized).not.toMatch(/https?:\/\//);
    expect(sanitized).not.toMatch(/<b>|[|•]/);
    expect(sanitized).toContain("menguat 1,25 persen");
    expect(sanitized).toContain("Bursa Efek Indonesia");
    expect(sanitized).toContain("turun 0,30 persen");

    const story: LiveMarketNewsItem = {
      id: "n-1",
      title: "Laba Bersih TLKM Tumbuh +4,2%",
      summary: "Didukung segmen data center dan layanan korporasi.",
      link: "https://example.com/tlkm",
      publisher: "Kontan",
      publishedAt: "2026-12-16T03:00:00.000Z",
      publishedWib: "16 Des 2026, 10.00 WIB",
      category: "CORPORATE",
      sentiment: "BULLISH",
      tickers: ["TLKM"],
    };
    const articleScript = buildArticleAudioScript(story);
    expect(articleScript).toContain("Kontan");
    expect(articleScript).toContain("Tumbuh 4,2 persen");

    const morningScript = buildMorningAudioScript(
      { headline: "Pagi BEI", summary: "IHSG berpeluang menguat +0,8%." },
      {
        editionLabel: "Edisi Pagi BEI",
        dateWibLabel: "16 Des 2026",
        sessionText: "Bursa Terbuka",
        themeBullets: ["Aliran asing masuk perbankan", "Harga Brent naik +1,9%"],
      },
      SAMPLE_MACRO
    );
    expect(morningScript).toContain("Audio Morning Desk");
    expect(morningScript).toContain("Edisi Pagi Bursa Efek Indonesia");
    expect(morningScript).toContain("Harga Brent naik 1,9 persen");
    expect(morningScript).not.toContain("naik naik");
    expect(morningScript).not.toMatch(/https?:\/\//);
  });

  it("selects up to 3 relevant regional FT pulse micro-bars per globe chapter", () => {
    const usBars = selectRegionalPulseBars("US", SAMPLE_MACRO);
    expect(usBars).toHaveLength(3);
    expect(usBars.map((b) => b.symbol)).toEqual(["S&P 500", "US 10Y", "DXY"]);

    const idBars = selectRegionalPulseBars("ID", SAMPLE_MACRO);
    expect(idBars.map((b) => b.symbol)).toEqual(["IHSG", "USD/IDR", "EIDO"]);
    for (const bar of idBars) {
      expect(bar.barWidthPct).toBeGreaterThanOrEqual(12);
      expect(bar.barWidthPct).toBeLessThanOrEqual(100);
    }

    expect(selectRegionalPulseBars("EU", [])).toEqual([]);
  });
});
