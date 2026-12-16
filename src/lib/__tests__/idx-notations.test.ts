import { describe, expect, it } from "vitest";
import { IDX_SPECIAL_NOTATIONS, detectIdxNotationAndFca } from "@/lib/idx-notations";
import type { LiveMarketNewsItem } from "@/types/market";

const makeNews = (overrides: Partial<LiveMarketNewsItem>): LiveMarketNewsItem => ({
  id: "news-1",
  title: "Berita Pasar",
  summary: "Ringkasan berita",
  link: "https://example.com/article",
  publisher: "Kontan",
  publishedAt: "2026-12-16T02:00:00.000Z",
  publishedWib: "16 Des 2026, 09.00 WIB",
  category: "CORPORATE",
  sentiment: "NEUTRAL",
  tickers: [],
  ...overrides,
});

describe("idx-notations registry & FCA/UMA deterministic detector", () => {
  it("contains core official IDX special notation codes", () => {
    expect(IDX_SPECIAL_NOTATIONS.X.title).toMatch(/Pemantauan Khusus/i);
    expect(IDX_SPECIAL_NOTATIONS.M.title).toMatch(/PKPU/i);
    expect(IDX_SPECIAL_NOTATIONS.E.severity).toBe("warning");
  });

  it("flags FCA price watch (<= Rp50) honestly as model_estimate and suggests fca_10 regime", () => {
    const res = detectIdxNotationAndFca({
      ticker: "TEST",
      price: 42,
      liveNews: [],
    });

    expect(res.hasWarning).toBe(true);
    expect(res.isLikelyFca).toBe(true);
    expect(res.suggestedRegime).toBe("fca_10");
    expect(res.signals[0].epistemic.tier).toBe("model_estimate");
    expect(res.signals[0].badgeLabel).toMatch(/FCA 10%/);
  });

  it("extracts RSS media_claim signals for UMA, FCA Notasi X, and Suspensi while ignoring unrelated multi-ticker roundups", () => {
    const res = detectIdxNotationAndFca({
      ticker: "FREN",
      price: 85,
      liveNews: [
        makeNews({
          id: "n-fca",
          title: "Masuk Papan Pemantauan Khusus, Saham FREN Kena Notasi X dan FCA",
          summary: "Bursa menempatkan saham FREN dalam skema Full Call Auction.",
          tickers: ["FREN"],
        }),
        makeNews({
          id: "n-uma",
          title: "BEI Terbitkan UMA Terkait Pergerakan Saham FREN",
          summary: "Unusual Market Activity tercatat pada perdagangan sepekan.",
          tickers: ["FREN"],
        }),
        makeNews({
          id: "n-unrelated-roundup",
          title: "IHSG Melemah, Saham Blue Chip Terkoreksi",
          summary: "Selain isu suspensi emiten tambang kecil, saham FREN, BBCA, BBRI, TLKM ikut bergerak.",
          tickers: ["FREN", "BBCA", "BBRI", "TLKM"],
        }),
      ],
    });

    expect(res.hasWarning).toBe(true);
    expect(res.isLikelyFca).toBe(true);
    expect(res.suggestedRegime).toBe("fca_10");
    expect(res.signals.some((s) => s.kind === "FCA" && s.epistemic.tier === "media_claim")).toBe(true);
    expect(res.signals.some((s) => s.kind === "UMA")).toBe(true);
    // Unrelated 4-ticker roundup mentioning suspensi must NOT flag FREN
    expect(res.signals.some((s) => s.kind === "SUSPENSI")).toBe(false);
  });

  it("returns clean state for liquid blue-chip stocks above Rp50 without warning headlines", () => {
    const res = detectIdxNotationAndFca({
      ticker: "BBCA",
      price: 10200,
      liveNews: [
        makeNews({
          id: "n-bbca",
          title: "Laba Bersih BBCA Tumbuh 12% YoY Didukung Kredit Korporasi",
          tickers: ["BBCA"],
        }),
      ],
    });

    expect(res.hasWarning).toBe(false);
    expect(res.isLikelyFca).toBe(false);
    expect(res.suggestedRegime).toBe("regular_asymmetric_7");
    expect(res.signals).toHaveLength(0);
    expect(res.primaryLabel).toBeNull();
  });
});
