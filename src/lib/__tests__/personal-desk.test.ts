import { describe, expect, it } from "vitest";
import { buildGlobalNewsChaptersAndPins } from "@/lib/global-news";
import { createDefaultPaperPortfolio } from "@/lib/paper-trading";
import { buildPersonalDeskHeroData } from "@/lib/personal-desk";
import type { CanvasWorkspaceState } from "@/lib/research-canvas";
import type { MarketQuote } from "@/lib/market-data";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

const SAMPLE_QUOTES: Record<string, MarketQuote> = {
  BBCA: {
    ticker: "BBCA",
    name: "Bank Central Asia Tbk",
    price: 9400,
    change: 125,
    changePercent: 1.35,
    previousClose: 9275,
    lastUpdated: "16:00 WIB",
    marketState: "CLOSED",
    isFallback: false,
  },
  ADRO: {
    ticker: "ADRO",
    name: "Alamtri Resources Indonesia Tbk",
    price: 2450,
    change: 80,
    changePercent: 3.38,
    previousClose: 2370,
    lastUpdated: "16:00 WIB",
    marketState: "CLOSED",
    isFallback: false,
  },
  BBRI: {
    ticker: "BBRI",
    name: "Bank Rakyat Indonesia Tbk",
    price: 4620,
    change: -40,
    changePercent: -0.86,
    previousClose: 4660,
    lastUpdated: "16:00 WIB",
    marketState: "CLOSED",
    isFallback: false,
  },
  TLKM: {
    ticker: "TLKM",
    name: "Telkom Indonesia Tbk",
    price: 2910,
    change: 10,
    changePercent: 0.34,
    previousClose: 2900,
    lastUpdated: "16:00 WIB",
    marketState: "CLOSED",
    isFallback: false,
  },
};

const SAMPLE_NEWS: LiveMarketNewsItem[] = [
  {
    id: "dom-bbri-1",
    title: "BBRI Catat Pertumbuhan Kredit Mikro Stabil Jelang Akhir Tahun",
    summary: "Kinerja penyaluran kredit BBRI menopang laba bersih.",
    link: "https://example.com/bbri",
    publisher: "Kontan",
    publishedAt: "2026-12-17T05:00:00.000Z",
    publishedWib: "17 Des 2026, 12.00 WIB",
    category: "CORPORATE",
    sentiment: "BULLISH",
    tickers: ["BBRI"],
  },
];

const SAMPLE_MACRO: MarketTickerItem[] = [
  { symbol: "IHSG", name: "IHSG", value: "7.410,00", change: 0.45, isPositive: true },
];

describe("buildPersonalDeskHeroData", () => {
  const { chapters } = buildGlobalNewsChaptersAndPins([], SAMPLE_NEWS);

  it("prioritizes Area Beli -> Dekat Target -> Global Catalyst -> Today News and caps at 3 rows", () => {
    const res = buildPersonalDeskHeroData({
      userName: "Land-Ra",
      // 17 Des 2026, 16:15 WIB = 09:15 UTC
      now: new Date("2026-12-17T09:15:00.000Z"),
      todayWibKey: "2026-12-17",
      customWatchlist: ["TLKM", "BBRI", "ADRO", "BBCA"],
      watchlistNotes: {
        BBCA: { targetBuyPrice: 9500 }, // hit (9400 <= 9500)
        TLKM: { targetBuyPrice: 2800 }, // near (+3.9% <= +5%)
      },
      quotes: SAMPLE_QUOTES,
      provider: "yahoo",
      macroTickers: SAMPLE_MACRO,
      chapters,
      domesticItems: SAMPLE_NEWS,
    });

    expect(res.greetingLine).toBe("Selamat Sore, Land-Ra.");
    expect(res.editionEyebrow).toContain("PASCA-TUTUP BEI");
    expect(res.scope).toBe("watchlist");
    expect(res.hitCount).toBe(1);
    expect(res.nearCount).toBe(1);
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0]?.ticker).toBe("BBCA");
    expect(res.rows[0]?.statusLabel).toBe("Area Beli");
    expect(res.rows[1]?.ticker).toBe("TLKM");
    expect(res.rows[1]?.statusLabel).toBe("Dekat Target");
    expect(res.rows[2]?.ticker).toBe("ADRO");
    expect(res.rows[2]?.statusTone).toBe("catalyst");
    expect(res.rows[2]?.linkedChapterId).not.toBeNull();
    expect(res.summarySentence).toContain("1 saham masuk Area Beli");
    expect(res.secondaryAction).toEqual({
      kind: "terminal",
      label: "Buka Terminal (1 Area Beli)",
      title: "Lihat saham yang masuk Area Beli di Terminal",
    });
  });

  it("prioritizes Lanjut Canvas secondary CTA when user has an active board and adds portfolio pill", () => {
    const paper = createDefaultPaperPortfolio();
    paper.positions = {
      ADRO: {
        ticker: "ADRO",
        lots: 100,
        avgPrice: 2200,
        updatedAt: "2026-12-16T08:00:00.000Z",
      },
    };
    paper.cashRp = 100_000_000 - 22_000_000;

    const canvasWorkspace: CanvasWorkspaceState = {
      version: 1,
      activeBoardId: "b-q4",
      boards: [
        {
          id: "b-q4",
          version: 1,
          title: "Tesis Energi Q4",
          theme: "warm",
          viewport: { x: 0, y: 0, zoom: 1 },
          nodes: [
            {
              id: "n1",
              type: "stock",
              ticker: "ADRO",
              name: "Alamtri Resources",
              sector: "Energi",
              range: "3Bl",
              x: 100,
              y: 100,
              width: 260,
              zIndex: 1,
            },
          ],
          edges: [],
          updatedAt: "2026-12-17T08:00:00.000Z",
        },
      ],
    };

    const res = buildPersonalDeskHeroData({
      userName: "Land-Ra",
      // 17 Des 2026, 09:30 WIB = 02:30 UTC (Sesi I)
      now: new Date("2026-12-17T02:30:00.000Z"),
      todayWibKey: "2026-12-17",
      customWatchlist: ["BBRI"],
      quotes: SAMPLE_QUOTES,
      provider: "yahoo",
      chapters,
      domesticItems: SAMPLE_NEWS,
      paperPortfolio: paper,
      canvasWorkspace,
    });

    expect(res.greetingLine).toBe("Selamat Pagi, Land-Ra.");
    expect(res.editionEyebrow).toContain("SESI I BEI");
    expect(res.isMarketOpen).toBe(true);
    expect(res.portfolioPill?.tone).toBe("positive");
    expect(res.portfolioPill?.label).toMatch(/^Porto \+/);
    expect(res.secondaryAction).toEqual({
      kind: "canvas",
      boardId: "b-q4",
      label: "Lanjut Canvas: Tesis Energi Q4",
      title: 'Buka papan riset "Tesis Energi Q4" di Mode Canvas',
    });
  });

  it("falls back cleanly to discovery scope when watchlist and holdings are empty", () => {
    const res = buildPersonalDeskHeroData({
      userName: "Investor Baru",
      now: new Date("2026-12-17T13:00:00.000Z"), // 20:00 WIB -> Selamat Malam
      customWatchlist: [],
      quotes: SAMPLE_QUOTES,
      provider: "yahoo",
      chapters,
      domesticItems: [],
    });

    expect(res.greetingLine).toBe("Selamat Malam, Investor Baru.");
    expect(res.scope).toBe("discovery");
    expect(res.rows).toHaveLength(3);
    expect(res.summarySentence).toContain("Watchlist masih kosong");
    expect(res.secondaryAction).toEqual({
      kind: "terminal",
      label: "Atur Watchlist",
      title: "Tambahkan saham pantauanmu di Terminal",
    });
  });

  it("exposes loading state without falsely claiming empty watchlist during cloud sync", () => {
    const res = buildPersonalDeskHeroData({
      userName: "Land-Ra",
      now: new Date("2026-12-17T06:00:00.000Z"), // 13:00 WIB -> Selamat Siang
      isCloudLoading: true,
    });

    expect(res.greetingLine).toBe("Selamat Siang, Land-Ra.");
    expect(res.isCloudLoading).toBe(true);
    expect(res.rows).toHaveLength(0);
    expect(res.summarySentence).toContain("Menyinkronkan watchlist");
  });
});
