import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WatchlistCatalystDigestSummary } from "@/lib/morning-brief";
import type { LiveMarketNewsItem } from "@/types/market";

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => ({
    bookmarkedItems: [],
    toggleBookmark: vi.fn(),
    watchlistNotes: {},
  }),
}));

vi.mock("@/lib/market-data", () => ({
  getCatalystsLedger: vi.fn().mockResolvedValue({ events: [] }),
  getQuotes: vi.fn().mockResolvedValue({ quotes: {}, provider: "yahoo" }),
  getNewsVideoDesk: vi.fn().mockResolvedValue({ videos: [] }),
}));

vi.mock("../NewsVideoDesk", () => ({
  NewsVideoDesk: () => <div data-testid="mock-video-desk" />,
}));

vi.mock("../NewsAmbientBackground", () => ({
  NewsAmbientBackground: () => null,
}));

vi.mock("../MarketBriefPanel", () => ({
  MarketBriefPanel: () => null,
}));

import { NewsFilterBar } from "../NewsFilterBar";
import { NewsView } from "../NewsView";
import { WatchlistCatalystDigest } from "../WatchlistCatalystDigest";

const SAMPLE_DIGEST: WatchlistCatalystDigestSummary = {
  scope: "watchlist",
  totalTickersWithSignals: 2,
  totalUpcomingCatalysts: 2,
  totalMatchedNews: 1,
  nearestCatalyst: null,
  groups: [
    {
      ticker: "CDIA",
      companyName: "Chandra Daya Investasi Tbk.",
      sector: "Infrastruktur",
      isInWatchlist: true,
      price: 334,
      changePercent: -0.6,
      targetBuyPrice: 350,
      targetStatus: "hit",
      targetDiffPercent: -4.57,
      catalysts: [
        {
          id: "cat-cdia-1",
          ticker: "CDIA",
          companyName: "Chandra Daya Investasi Tbk.",
          kind: "DIVIDEND",
          title: "Ex-Date Dividen CDIA",
          dateIso: "2026-10-01",
          dateLabel: "1 Okt 2026",
          summary: "Ex-dividen tunai.",
          epistemic: {
            tier: "verified_live",
            asOf: "2026-12-17T02:00:00.000Z",
            sourceLabel: "Yahoo Finance Calendar",
          },
        },
      ],
      newsItems: [
        {
          id: "news-cdia-1",
          title: "Rebalancing MarketVector Depak 6 Saham RI dari Indeks, Ada BREN, CDIA dan PANI",
          summary: "Rebalancing indeks global.",
          link: "https://katadata.co.id/cdia",
          publisher: "Katadata.co.id",
          publishedAt: "2026-12-14T04:42:00.000Z",
          publishedWib: "14 Des, 11.42 WIB",
          category: "CORPORATE",
          sentiment: "NEUTRAL",
          tickers: ["CDIA"],
        },
      ],
      totalNewsCount: 1,
      todayNewsCount: 0,
    },
    {
      ticker: "MDLA",
      companyName: "Medela Potentia Tbk.",
      sector: "Kesehatan",
      isInWatchlist: true,
      price: 180,
      changePercent: 0,
      targetStatus: "none",
      targetDiffPercent: 0,
      catalysts: [
        {
          id: "cat-mdla-1",
          ticker: "MDLA",
          companyName: "Medela Potentia Tbk.",
          kind: "DIVIDEND",
          title: "Ex-Date Dividen MDLA",
          dateIso: "2026-12-24",
          dateLabel: "24 Des 2026",
          summary: "Ex-dividen mendatang.",
          epistemic: {
            tier: "verified_live",
            asOf: "2026-12-17T02:00:00.000Z",
            sourceLabel: "Yahoo Finance Calendar",
          },
        },
      ],
      newsItems: [],
      totalNewsCount: 0,
      todayNewsCount: 0,
    },
    {
      ticker: "SUPA",
      companyName: "Super Bank Indonesia Tbk.",
      sector: "Keuangan",
      isInWatchlist: true,
      price: 462,
      changePercent: 0.87,
      targetStatus: "none",
      targetDiffPercent: 0,
      catalysts: [],
      newsItems: [],
      totalNewsCount: 0,
      todayNewsCount: 0,
    },
  ],
};

function makeWireNewsList(count: number): LiveMarketNewsItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `wire-story-${idx + 1}`,
    title: `Berita Pasar Modal BEI #${idx + 1}`,
    summary: "Ringkasan pergerakan indeks dan emiten.",
    link: `https://example.com/news-${idx + 1}`,
    publisher: "Kontan",
    publishedAt: "2026-12-17T02:00:00.000Z",
    publishedWib: "Hari ini, 09.00 WIB",
    category: "CORPORATE",
    sentiment: "NEUTRAL",
    tickers: ["BBCA"],
  }));
}

describe("News Editorial Broadsheet De-clutter UI", () => {
  let intersectionCallback: ((entries: IntersectionObserverEntry[]) => void) | null = null;

  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/?mode=berita");
    intersectionCallback = null;

    class MockIntersectionObserver {
      constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
        intersectionCallback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders quiet ticker in compact strip, neutral 0,00% price color, muted 0 berita state, and Riwayat badge for past catalysts", () => {
    const onSelectStock = vi.fn();
    render(
      <WatchlistCatalystDigest
        digest={SAMPLE_DIGEST}
        todayWibKey="2026-12-17"
        selectedTickerFilter={null}
        onFilterByTicker={vi.fn()}
        onOpenStoryPreview={vi.fn()}
        onSelectStockFromNews={onSelectStock}
      />
    );

    // Past catalyst shows Riwayat badge; upcoming does not
    expect(screen.getByText("Riwayat")).toBeInTheDocument();

    // MDLA 0,00% uses neutral slate text rather than green
    const flatPctEl = screen.getByText("0,00%");
    expect(flatPctEl).toHaveClass("text-[#5A6068]");
    expect(flatPctEl).not.toHaveClass("text-[#0D6343]");

    // MDLA 0 berita is a non-interactive label rather than a clickable "Saring berita" button
    expect(screen.getByText("0 berita")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Saring berita$/i })).not.toBeInTheDocument();

    // SUPA is moved out of empty cards into the compact quiet-watchlist-strip
    const quietStrip = screen.getByTestId("quiet-watchlist-strip");
    expect(quietStrip).toHaveTextContent("SUPA");
    expect(quietStrip).toHaveTextContent("+0,87%");
    expect(screen.queryByText(/Belum ada katalis terjadwal atau berita 3 hari terakhir untuk SUPA/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /SUPA/i }));
    expect(onSelectStock).toHaveBeenCalledWith("SUPA", "", "Riset SUPA");
  });

  it("renders simplified FT-style NewsFilterBar without count clutter or solid black blocks", async () => {
    const onSelectPublisherGroup = vi.fn();
    const onSelectSentiment = vi.fn();
    const onResetFilters = vi.fn();
    const onOpenTerminalWatchlist = vi.fn();

    const { rerender } = render(
      <NewsFilterBar
        provider="yahoo"
        totalLiveNewsCount={10}
        todayNewsCount={5}
        categoryCounts={{ ALL: 10, CORPORATE: 6 }}
        publisherCounts={{ ALL: 10, CNBC: 4, ANTARA: 1, CNN: 2, KONTAN: 2, OTHER: 1 }}
        selectedCategory="ALL"
        onSelectCategory={vi.fn()}
        selectedTimeRange="ALL"
        onSelectTimeRange={vi.fn()}
        watchlistSize={3}
        liveWatchlistCount={0}
        onlyWatchlist={false}
        onToggleWatchlist={vi.fn()}
        selectedSentiment="ALL"
        onSelectSentiment={onSelectSentiment}
        selectedPublisherGroup="ALL"
        onSelectPublisherGroup={onSelectPublisherGroup}
        onlyVideoView={false}
        onToggleVideoView={vi.fn()}
        onlyBookmarked={false}
        bookmarkedCount={0}
        onToggleBookmarkedView={vi.fn()}
        selectedTickerFilter={null}
        filteredLiveNewsCount={10}
        activeBriefHeadline="IHSG Menguat"
        onClearTickerFilter={vi.fn()}
        onSelectStockFromNews={vi.fn()}
        hasActiveFilters={false}
        onResetFilters={onResetFilters}
      />
    );

    // Baris 1: Category tabs have clean labels without (count) soup
    const corpTab = screen.getByRole("tab", { name: "Korporasi & bursa" });
    expect(corpTab).toBeInTheDocument();
    expect(corpTab).not.toHaveTextContent("(6)");

    // Zero-state Tersimpan & Watchlist hide "(0)" visually while keeping accessible aria-label
    const savedBtn = screen.getByRole("button", { name: "Tersimpan (0)" });
    expect(savedBtn).not.toHaveTextContent("(0)");
    const watchlistBtn = screen.getByRole("button", { name: "Berita Watchlist (0)" });
    expect(watchlistBtn).toHaveTextContent("Watchlist");
    expect(watchlistBtn).not.toHaveTextContent("(0)");

    // Baris 2: Time switch avoids duplicate counts and heavy #1D1F23 black fill
    const threeDaysBtn = screen.getByRole("button", { name: "3 Hari" });
    expect(threeDaysBtn).toHaveAttribute("aria-pressed", "true");
    expect(threeDaysBtn.querySelector("span[aria-hidden='true']")).toHaveClass("bg-[#FCFBF7]");
    expect(threeDaysBtn.querySelector("span[aria-hidden='true']")).not.toHaveClass("bg-[#1D1F23]");

    // Single summary count on the right
    expect(screen.getByText(/Menampilkan/i).parentElement).toHaveTextContent("Menampilkan 10 berita");
    expect(screen.queryByRole("button", { name: "Reset semua" })).not.toBeInTheDocument();

    // Popovers start closed
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // Open Media popover and choose CNBC
    const mediaTrigger = screen.getByRole("button", { name: /Media:\s*Semua/i });
    expect(mediaTrigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(mediaTrigger);

    const mediaListbox = screen.getByRole("listbox", { name: "Filter sumber media" });
    expect(mediaListbox).toBeInTheDocument();
    const cnbcOption = screen.getByRole("option", { name: /CNBC/i });
    expect(cnbcOption).toHaveTextContent("4");
    fireEvent.click(cnbcOption);
    expect(onSelectPublisherGroup).toHaveBeenCalledWith("CNBC");
    expect(mediaTrigger).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    // Keyboard navigation + Escape close on Sentiment popover
    const sentimentTrigger = screen.getByRole("button", { name: /Sentimen:\s*Semua/i });
    fireEvent.click(sentimentTrigger);
    const sentimentListbox = screen.getByRole("listbox", { name: "Filter sentimen berita" });
    expect(sentimentListbox).toBeInTheDocument();
    fireEvent.keyDown(sentimentListbox, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Semua");
    fireEvent.keyDown(sentimentListbox, { key: "End" });
    expect(document.activeElement).toHaveTextContent("Negatif");
    fireEvent.keyDown(sentimentListbox, { key: "Home" });
    expect(document.activeElement).toHaveTextContent("Semua");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(sentimentTrigger).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    // Outside pointerdown closes open Sentiment popover
    fireEvent.click(sentimentTrigger);
    expect(screen.getByRole("listbox", { name: "Filter sentimen berita" })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(sentimentTrigger).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    // Active state renders Teal highlight, count badge when > 0, 1-click clear X, and Reset button
    rerender(
      <NewsFilterBar
        provider="yahoo"
        totalLiveNewsCount={10}
        todayNewsCount={5}
        categoryCounts={{ ALL: 10, CORPORATE: 6 }}
        publisherCounts={{ ALL: 10, CNBC: 4, ANTARA: 1, CNN: 2, KONTAN: 2, OTHER: 1 }}
        selectedCategory="ALL"
        onSelectCategory={vi.fn()}
        selectedTimeRange="TODAY"
        onSelectTimeRange={vi.fn()}
        watchlistSize={3}
        liveWatchlistCount={2}
        onlyWatchlist={false}
        onToggleWatchlist={vi.fn()}
        selectedSentiment="BULLISH"
        onSelectSentiment={onSelectSentiment}
        selectedPublisherGroup="CNBC"
        onSelectPublisherGroup={onSelectPublisherGroup}
        onlyVideoView={false}
        onToggleVideoView={vi.fn()}
        onlyBookmarked={false}
        bookmarkedCount={2}
        onToggleBookmarkedView={vi.fn()}
        selectedTickerFilter={null}
        filteredLiveNewsCount={4}
        activeBriefHeadline="IHSG Menguat"
        onClearTickerFilter={vi.fn()}
        onSelectStockFromNews={vi.fn()}
        hasActiveFilters={true}
        onResetFilters={onResetFilters}
      />
    );

    const todayBtn = screen.getByRole("button", { name: "Hari ini" });
    expect(todayBtn.querySelector("span.bg-\\[\\#1E7B85\\]")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Berita Watchlist (2)" })).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "Tersimpan (2)" })).toHaveTextContent("2");

    expect(screen.getByRole("button", { name: /Media:\s*CNBC/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sentimen:\s*Positif/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hapus filter media" }));
    expect(onSelectPublisherGroup).toHaveBeenCalledWith("ALL");

    fireEvent.click(screen.getByRole("button", { name: "Hapus filter sentimen" }));
    expect(onSelectSentiment).toHaveBeenCalledWith("ALL");

    fireEvent.click(screen.getByRole("button", { name: "Reset semua" }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);

    // Empty watchlist + Video archive mode
    rerender(
      <NewsFilterBar
        provider="yahoo"
        totalLiveNewsCount={10}
        todayNewsCount={5}
        categoryCounts={{ ALL: 10, CORPORATE: 6 }}
        publisherCounts={{ ALL: 10, CNBC: 4, ANTARA: 1, CNN: 2, KONTAN: 2, OTHER: 1 }}
        selectedCategory="ALL"
        onSelectCategory={vi.fn()}
        selectedTimeRange="ALL"
        onSelectTimeRange={vi.fn()}
        watchlistSize={0}
        liveWatchlistCount={0}
        onlyWatchlist={false}
        onToggleWatchlist={vi.fn()}
        onOpenTerminalWatchlist={onOpenTerminalWatchlist}
        selectedSentiment="ALL"
        onSelectSentiment={onSelectSentiment}
        selectedPublisherGroup="ALL"
        onSelectPublisherGroup={onSelectPublisherGroup}
        onlyVideoView={true}
        onToggleVideoView={vi.fn()}
        onlyBookmarked={false}
        bookmarkedCount={0}
        onToggleBookmarkedView={vi.fn()}
        selectedTickerFilter={null}
        filteredLiveNewsCount={10}
        activeBriefHeadline="IHSG Menguat"
        onClearTickerFilter={vi.fn()}
        onSelectStockFromNews={vi.fn()}
      />
    );

    expect(screen.getByText("Mode arsip video")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Atur Watchlist" }));
    expect(onOpenTerminalWatchlist).toHaveBeenCalledTimes(1);
  });

  it("keeps NewsFloatingDock hidden while filter bar is visible, reveals it right-aligned on scroll past, and places keyboard hint in Kawat Pasar", () => {
    render(
      <NewsView
        provider="yahoo"
        liveNewsItems={makeWireNewsList(14)}
        onSelectStockFromNews={vi.fn()}
        hideEmbeddedTicker
      />
    );

    // Keyboard hint now lives in Kawat Pasar header
    expect(screen.getByText("Navigasi")).toBeInTheDocument();

    // Initially visible filter bar -> dock stays hidden
    expect(screen.queryByRole("navigation", { name: "Aksi cepat berita" })).not.toBeInTheDocument();

    act(() => {
      intersectionCallback?.([
        {
          isIntersecting: false,
          boundingClientRect: { bottom: 20 } as DOMRectReadOnly,
        } as IntersectionObserverEntry,
      ]);
    });

    const dockNav = screen.getByRole("navigation", { name: "Aksi cepat berita" });
    expect(dockNav).toBeInTheDocument();
    expect(dockNav).toHaveClass("rounded-md");
    expect(dockNav.parentElement).toHaveClass("lg:justify-end");
  });
});
