import { useEffect, useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasConflictInfo } from "@/components/auth/UserDataProvider";
import { detectIdxNotationAndFca } from "@/lib/idx-notations";
import type { MarketQuote } from "@/lib/market-data";
import { findCanvasBacklinks, type CanvasWorkspaceState } from "@/lib/research-canvas";
import { evaluateTargetBuyStatus } from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams("mode=canvas"),
}));

const mockUserCloudState = {
  isAuthenticated: true,
  isSessionPending: false,
  syncStatus: "synced" as const,
  customWatchlist: [],
  bookmarkedItems: [],
  toggleBookmark: vi.fn(),
  pinNewsToCanvas: vi.fn(),
  canvasWorkspace: null as CanvasWorkspaceState | null,
  canvasConflict: null as CanvasConflictInfo | null,
  saveCanvasWorkspace: vi.fn(),
  resolveCanvasConflictWithCloud: vi.fn(),
  forceSaveCanvasConflictLocal: vi.fn(),
};

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => mockUserCloudState,
}));

vi.mock("@/lib/market-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/market-data")>();
  return {
    ...actual,
    getNewsVideoDesk: vi.fn().mockResolvedValue({ videos: [] }),
    getHistory: vi.fn().mockResolvedValue({ points: [], isFallback: true }),
    getIllustrativeHistoryPoints: vi.fn().mockReturnValue([
      { date: "2026-10-01", open: 9500, high: 9650, low: 9450, close: 9600, volume: 1000000 },
      { date: "2026-11-01", open: 9600, high: 9900, low: 9550, close: 9850, volume: 1200000 },
      { date: "2026-12-01", open: 9850, high: 10200, low: 9800, close: 10150, volume: 1300000 },
    ]),
    getCatalystsLedger: vi.fn().mockResolvedValue({
      provider: "yahoo",
      events: [],
      isFallback: false,
      timestamp: "2026-12-16T08:00:00.000Z",
    }),
  };
});

import { NewsReaderDrawer } from "@/components/news/NewsReaderDrawer";
import { TerminalAssetHeader } from "@/components/terminal/TerminalAssetHeader";
import { ResearchCanvasWorkspace } from "../ResearchCanvasWorkspace";

const SAMPLE_STORY: LiveMarketNewsItem = {
  id: "news-bbca-story-1",
  title: "Kredit Korporasi BBCA Tumbuh 14% YoY",
  summary: "Ekspansi kredit berkualitas menjaga rasio NPL tetap rendah.",
  link: "https://example.com/bbca-story",
  publisher: "Kontan",
  publishedAt: "2026-12-16T05:00:00.000Z",
  publishedWib: "16 Des 2026, 12.00 WIB",
  category: "CORPORATE",
  sentiment: "BULLISH",
  tickers: ["BBCA"],
};

function buildPaket21Workspace(): CanvasWorkspaceState {
  return {
    version: 1,
    activeBoardId: "board-main",
    boards: [
      {
        version: 1,
        id: "board-main",
        title: "Tesis Utama BBCA",
        theme: "warm",
        viewport: { x: 0, y: 0, zoom: 1 },
        updatedAt: "2026-12-16T10:00:00.000Z",
        nodes: [
          {
            id: "zone-bank",
            type: "zone",
            title: "Kluster Bank Big-4",
            tone: "teal",
            x: 40,
            y: 40,
            width: 680,
            height: 420,
            zIndex: 0,
          },
          {
            id: "news-bbca",
            type: "news",
            articleId: SAMPLE_STORY.id,
            title: SAMPLE_STORY.title,
            publisher: SAMPLE_STORY.publisher,
            publishedWib: SAMPLE_STORY.publishedWib,
            summary: SAMPLE_STORY.summary,
            link: SAMPLE_STORY.link,
            sentiment: "BULLISH",
            tickers: ["BBCA"],
            x: 70,
            y: 90,
            width: 280,
            zIndex: 1,
            evidenceStatus: "verified",
          },
          {
            id: "stock-bbca",
            type: "stock",
            ticker: "BBCA",
            name: "Bank Central Asia Tbk",
            sector: "Keuangan",
            range: "3Bl",
            x: 390,
            y: 90,
            width: 272,
            zIndex: 2,
            evidenceStatus: "verified",
          },
          {
            id: "note-outside",
            type: "note",
            title: "Risiko Makro Global",
            body: "Pantau imbal hasil obligasi AS.",
            tone: "crimson",
            x: 780,
            y: 120,
            width: 250,
            zIndex: 3,
            evidenceStatus: "claim",
          },
        ],
        edges: [
          {
            id: "edge-1",
            fromNodeId: "news-bbca",
            toNodeId: "stock-bbca",
            tone: "teal",
            label: "Ekspansi Kredit",
            directed: true,
            style: "solid",
            evidenceStatus: "verified",
          },
          {
            id: "edge-2",
            fromNodeId: "note-outside",
            toNodeId: "stock-bbca",
            tone: "red",
            label: "Tekanan Yield",
            directed: true,
            style: "solid",
            relation: "contradicts",
            evidenceStatus: "claim",
          },
        ],
      },
      {
        version: 1,
        id: "board-second",
        title: "Papan Dividen Bank",
        theme: "obsidian",
        viewport: { x: 0, y: 0, zoom: 1 },
        updatedAt: "2026-12-16T08:00:00.000Z",
        nodes: [
          {
            id: "stock-bbca-2",
            type: "stock",
            ticker: "BBCA",
            name: "Bank Central Asia Tbk",
            sector: "Keuangan",
            range: "1Th",
            x: 120,
            y: 120,
            width: 272,
            zIndex: 1,
          },
        ],
        edges: [],
      },
    ],
  };
}

function StatefulCanvasHarness({
  quotes = {},
}: {
  quotes?: Record<string, MarketQuote>;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    mockUserCloudState.saveCanvasWorkspace = vi.fn((next: CanvasWorkspaceState) => {
      mockUserCloudState.canvasWorkspace = next;
      setTick((t) => t + 1);
    });
  }, []);
  return (
    <ResearchCanvasWorkspace
      provider="illustrative"
      quotes={quotes}
      liveNewsItems={[SAMPLE_STORY]}
    />
  );
}

describe("Paket 21: Canvas Semantic Graph, Stock Thresholds, Zone Collapse & Backlinks", () => {
  beforeEach(() => {
    mockUserCloudState.canvasWorkspace = buildPaket21Workspace();
    mockUserCloudState.canvasConflict = null;
  });

  it("edits semantic edge relations, updates edge pills, and reflects conviction balance in The Ledger without AI clutter", () => {
    render(<StatefulCanvasHarness />);

    expect(screen.queryByRole("button", { name: /Konsultasi AI|Tanya AI|Bedah/i })).toBeNull();

    // Select edge-1 via its midpoint label pill
    fireEvent.click(screen.getByRole("button", { name: /Ekspansi Kredit/i }));

    // Semantic relation group in CanvasEdgeInspector
    const relGroup = screen.getByRole("group", { name: /Relasi semantik tali/i });
    fireEvent.click(within(relGroup).getByRole("button", { name: /Mendukung/i }));

    // Midpoint pill now displays semantic "+ Dukung" badge
    expect(screen.getByRole("button", { name: /\+ Dukung.*Ekspansi Kredit/i })).toBeInTheDocument();

    // Open The Ledger & inspect Keseimbangan Bukti Tesis card
    fireEvent.click(screen.getByRole("button", { name: /The Ledger/i }));
    const convictionSection = screen.getByRole("region", {
      name: /Keseimbangan Bukti Tesis/i,
    });
    expect(convictionSection).toHaveTextContent("Dominan Mendukung");
    expect(convictionSection).toHaveTextContent("67% bobot mendukung");
    expect(convictionSection).toHaveTextContent("● Terverifikasi 1");
    expect(convictionSection).toHaveTextContent("○ Klaim 1");
  });

  it("renders manual Target & Invalidasi threshold lines in MiniStockSparkline and triggers live status badge", () => {
    const quotes: Record<string, MarketQuote> = {
      BBCA: {
        ticker: "BBCA",
        name: "Bank Central Asia Tbk",
        price: 11200,
        change: 250,
        changePercent: 2.28,
        previousClose: 10950,
        lastUpdated: "15.00 WIB",
        marketState: "OPEN",
      },
    };

    render(<StatefulCanvasHarness quotes={quotes} />);

    const targetInput = screen.getByLabelText("Target") as HTMLInputElement;
    const invalInput = screen.getByLabelText("Inval") as HTMLInputElement;

    fireEvent.focus(targetInput);
    fireEvent.change(targetInput, { target: { value: "11000" } });
    fireEvent.blur(targetInput);

    fireEvent.focus(invalInput);
    fireEvent.change(invalInput, { target: { value: "9000" } });
    fireEvent.blur(invalInput);

    expect(screen.getByLabelText("Garis target harga tesis")).toBeInTheDocument();
    expect(screen.getByLabelText("Garis invalidasi tesis")).toBeInTheDocument();
    expect(screen.getByText("Target Tercapai")).toBeInTheDocument();
  });

  it("collapses and expands CanvasZoneNode to hide enclosed cards and auto-expands on Ledger focus", async () => {
    render(<StatefulCanvasHarness />);

    expect(screen.getByText(SAMPLE_STORY.title)).toBeInTheDocument();
    expect(screen.getAllByText("BBCA")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Ekspansi Kredit/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tekanan Yield/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lipat Zona" }));

    expect(screen.queryByText(SAMPLE_STORY.title)).not.toBeInTheDocument();
    expect(screen.queryAllByText("BBCA")).toHaveLength(0);
    // Internal edge (news-bbca -> stock-bbca) hidden, while cross-zone edge (note-outside -> stock-bbca) remains re-anchored
    expect(screen.queryByRole("button", { name: /Ekspansi Kredit/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tekanan Yield/i })).toBeInTheDocument();
    expect(screen.getByText("2 kartu terlipat")).toBeInTheDocument();
    // Outside card remains visible
    expect(screen.getByDisplayValue("Risiko Makro Global")).toBeInTheDocument();

    // Auto-expand when focusing an enclosed card (BBCA stock) from The Ledger
    fireEvent.click(screen.getByRole("button", { name: /The Ledger/i }));
    const bbcaLedgerHeading = screen.getByRole("heading", { name: /BBCA · Bank Central Asia Tbk/i });
    const bbcaArticle = bbcaLedgerHeading.closest("article") as HTMLElement;
    fireEvent.click(within(bbcaArticle).getByRole("button", { name: /Fokus di Kanvas/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /The Ledger/i })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Lipat Zona" })).toBeInTheDocument();
    });
    expect(screen.getByText(SAMPLE_STORY.title)).toBeInTheDocument();
    expect(screen.getByText("Bank Central Asia Tbk")).toBeInTheDocument();
  });

  it("displays Canvas backlink pills in TerminalAssetHeader and NewsReaderDrawer and navigates to the target board", () => {
    const ws = buildPaket21Workspace();
    const bbcaBacklinks = findCanvasBacklinks(ws, { ticker: "BBCA" });
    const onOpenCanvasBoard = vi.fn();

    const { rerender } = render(
      <TerminalAssetHeader
        selectedTicker="BBCA"
        stock={{
          ticker: "BBCA",
          name: "Bank Central Asia Tbk",
          sector: "Keuangan",
          currentPrice: 10200,
          change1D: 1.2,
          marketCapTrillion: 1250,
        }}
        provider="illustrative"
        activePrice={10200}
        activePbv={4.4}
        isMissingYahooTicker={false}
        healthPillars={[]}
        onTriggerPillarAction={vi.fn()}
        isInWatchlist={false}
        isWatchlistFull={false}
        targetBuyEval={evaluateTargetBuyStatus(10200)}
        isTargetEditorOpen={false}
        targetEditorPriceStr=""
        targetEditorNoteStr=""
        onToggleTargetEditor={vi.fn()}
        onTargetPriceInput={vi.fn()}
        onTargetNoteInput={vi.fn()}
        onSaveTargetEditor={vi.fn()}
        onDeleteTargetMeta={vi.fn()}
        onCloseTargetEditor={vi.fn()}
        hasSaveWatchlistMeta={false}
        copiedResearchTicker={null}
        onCopyResearch={vi.fn()}
        showPinnedCanvasState={true}
        onPinStockToCanvas={vi.fn()}
        canvasBacklinks={bbcaBacklinks}
        onOpenCanvasBoard={onOpenCanvasBoard}
        isMarketStatsOpen={false}
        onToggleMarketStats={vi.fn()}
        notationAssessment={detectIdxNotationAndFca({ ticker: "BBCA", price: 10200 })}
      />
    );

    // 2 boards contain BBCA -> opens board picker menu
    const multiBtn = screen.getByRole("button", { name: /Ada di 2 Papan Canvas/i });
    fireEvent.click(multiBtn);
    const secondBoardItem = screen.getByRole("menuitem", { name: /Papan Dividen Bank/i });
    fireEvent.click(secondBoardItem);
    expect(onOpenCanvasBoard).toHaveBeenCalledWith("board-second");

    // 1 board backlink -> jumps immediately
    rerender(
      <TerminalAssetHeader
        selectedTicker="BBCA"
        stock={{
          ticker: "BBCA",
          name: "Bank Central Asia Tbk",
          sector: "Keuangan",
          currentPrice: 10200,
          change1D: 1.2,
          marketCapTrillion: 1250,
        }}
        provider="illustrative"
        activePrice={10200}
        activePbv={4.4}
        isMissingYahooTicker={false}
        healthPillars={[]}
        onTriggerPillarAction={vi.fn()}
        isInWatchlist={false}
        isWatchlistFull={false}
        targetBuyEval={evaluateTargetBuyStatus(10200)}
        isTargetEditorOpen={false}
        targetEditorPriceStr=""
        targetEditorNoteStr=""
        onToggleTargetEditor={vi.fn()}
        onTargetPriceInput={vi.fn()}
        onTargetNoteInput={vi.fn()}
        onSaveTargetEditor={vi.fn()}
        onDeleteTargetMeta={vi.fn()}
        onCloseTargetEditor={vi.fn()}
        hasSaveWatchlistMeta={false}
        copiedResearchTicker={null}
        onCopyResearch={vi.fn()}
        showPinnedCanvasState={true}
        onPinStockToCanvas={vi.fn()}
        canvasBacklinks={[bbcaBacklinks[0]]}
        onOpenCanvasBoard={onOpenCanvasBoard}
        isMarketStatsOpen={false}
        onToggleMarketStats={vi.fn()}
        notationAssessment={detectIdxNotationAndFca({ ticker: "BBCA", price: 10200 })}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Ada di 1 Papan Canvas/i }));
    expect(onOpenCanvasBoard).toHaveBeenCalledWith("board-main");

    // NewsReaderDrawer backlink pill
    const onCloseNews = vi.fn();
    const onOpenFromNews = vi.fn();
    render(
      <NewsReaderDrawer
        story={SAMPLE_STORY}
        storyIndex={0}
        totalStories={1}
        watchlistSet={new Set()}
        onClose={onCloseNews}
        onNavigateStory={vi.fn()}
        onSelectStockFromNews={vi.fn()}
        onOpenCanvasBoard={onOpenFromNews}
      />
    );

    const newsBacklinks = screen.getAllByRole("button", { name: /Ada di 1 Papan Canvas/i });
    fireEvent.click(newsBacklinks[newsBacklinks.length - 1]);
    expect(onCloseNews).toHaveBeenCalledTimes(1);
    expect(onOpenFromNews).toHaveBeenCalledWith("board-main");
  });
});
