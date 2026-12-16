import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { detectIdxNotationAndFca } from "@/lib/idx-notations";
import { IDX_LQ45_UNIVERSE } from "@/lib/idx-universe";
import { buildScreenerRow } from "@/lib/stock-screener";
import { evaluateTargetBuyStatus } from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => ({
    watchlistNotes: {},
  }),
}));

vi.mock("@/lib/market-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/market-data")>();
  const fixtureRows = IDX_LQ45_UNIVERSE.map((entry) =>
    buildScreenerRow({
      ticker: entry.ticker,
      name: entry.name,
      sector: entry.sector,
      inIdx30: entry.inIdx30,
      price: entry.fallback.price,
      changePercent: entry.fallback.changePercent,
      marketCapTrillion: entry.fallback.marketCapTrillion,
      peRatio: entry.fallback.peRatio,
      pbvRatio: entry.fallback.pbvRatio,
      roe: entry.fallback.roe,
      der: entry.fallback.der,
      dividendYield: entry.fallback.dividendYield,
      isLive: false,
    })
  );
  return {
    ...actual,
    getScreenerUniverse: vi.fn().mockResolvedValue({
      provider: "illustrative",
      universe: "idx30",
      isFallback: true,
      rows: fixtureRows.filter((r) => r.inIdx30),
      timestamp: "2026-12-16T07:00:00.000Z",
    }),
  };
});

import { IdxScreenerPane } from "../IdxScreenerPane";
import { TerminalAssetHeader } from "../TerminalAssetHeader";

describe("TerminalAssetHeader IDX Special Notation & FCA warning pill", () => {
  const baseProps = {
    isMissingYahooTicker: false,
    healthPillars: [],
    onTriggerPillarAction: vi.fn(),
    isInWatchlist: false,
    isWatchlistFull: false,
    targetBuyEval: evaluateTargetBuyStatus(38),
    isTargetEditorOpen: false,
    targetEditorPriceStr: "",
    targetEditorNoteStr: "",
    onToggleTargetEditor: vi.fn(),
    onTargetPriceInput: vi.fn(),
    onTargetNoteInput: vi.fn(),
    onSaveTargetEditor: vi.fn(),
    onDeleteTargetMeta: vi.fn(),
    onCloseTargetEditor: vi.fn(),
    hasSaveWatchlistMeta: false,
    copiedResearchTicker: null,
    onCopyResearch: vi.fn(),
    showPinnedCanvasState: false,
    onPinStockToCanvas: vi.fn(),
    isMarketStatsOpen: false,
    onToggleMarketStats: vi.fn(),
  };

  it("displays FCA price-watch warning for stocks <= Rp50 and UMA news signal cleanly", () => {
    const fcaAssessment = detectIdxNotationAndFca({ ticker: "ABCD", price: 38 });
    const { rerender } = render(
      <TerminalAssetHeader
        {...baseProps}
        selectedTicker="ABCD"
        stock={{
          ticker: "ABCD",
          name: "Emiten Pemantauan Khusus Tbk",
          sector: "Industri",
          currentPrice: 38,
          change1D: -2.5,
          marketCapTrillion: 0.4,
        }}
        provider="yahoo"
        activePrice={38}
        activePbv={0.8}
        notationAssessment={fcaAssessment}
      />
    );

    expect(screen.getByText(/Indikasi Harga ≤Rp50 \(Potensi FCA 10%\)/)).toBeTruthy();

    const umaNews: LiveMarketNewsItem = {
      id: "uma-1",
      title: "BEI Pantau UMA Pergerakan Saham XYZM",
      summary: "Unusual Market Activity terjadi pekan ini.",
      link: "https://example.com/uma",
      publisher: "CNBC Indonesia",
      publishedAt: "2026-12-16T04:00:00.000Z",
      publishedWib: "16 Des 2026, 11.00 WIB",
      category: "CORPORATE",
      sentiment: "NEUTRAL",
      tickers: ["XYZM"],
    };

    const umaAssessment = detectIdxNotationAndFca({
      ticker: "XYZM",
      price: 420,
      liveNews: [umaNews],
    });

    rerender(
      <TerminalAssetHeader
        {...baseProps}
        selectedTicker="XYZM"
        stock={{
          ticker: "XYZM",
          name: "XYZ Mineral Tbk",
          sector: "Bahan Baku & Tambang",
          currentPrice: 420,
          change1D: 12.0,
          marketCapTrillion: 2.1,
        }}
        provider="yahoo"
        activePrice={420}
        activePbv={1.4}
        notationAssessment={umaAssessment}
      />
    );

    expect(screen.getByText("Sinyal Berita UMA")).toBeTruthy();

    const cleanAssessment = detectIdxNotationAndFca({ ticker: "BBCA", price: 10200 });
    rerender(
      <TerminalAssetHeader
        {...baseProps}
        selectedTicker="BBCA"
        stock={{
          ticker: "BBCA",
          name: "Bank Central Asia Tbk",
          sector: "Keuangan",
          currentPrice: 10200,
          change1D: 0.5,
          marketCapTrillion: 1250,
        }}
        provider="yahoo"
        activePrice={10200}
        activePbv={4.4}
        notationAssessment={cleanAssessment}
      />
    );

    expect(screen.queryByText(/Potensi FCA|Sinyal Berita UMA/)).toBeNull();
  });
});

describe("IdxScreenerPane IDX Thematic Baskets", () => {
  it("filters screener table rows when selecting a thematic basket chip and resets cleanly", async () => {
    render(
      <IdxScreenerPane
        provider="illustrative"
        selectedTicker="BBCA"
        customWatchlist={["BBCA", "ANTM"]}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText("BBCA").length).toBeGreaterThan(0);
    });

    const chip = screen.getByRole("button", { name: "Hilirisasi Mineral & EV" });
    fireEvent.click(chip);

    await waitFor(() => {
      expect(screen.queryByText("Bank Central Asia Tbk")).toBeNull();
      expect(screen.getAllByText("Aneka Tambang Tbk").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: "Semua" }));
    await waitFor(() => {
      expect(screen.getAllByText("Bank Central Asia Tbk").length).toBeGreaterThan(0);
    });
  });
});
