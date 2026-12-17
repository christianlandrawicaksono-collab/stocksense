import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NEWS_FILTERS_STORAGE_KEY } from "@/lib/news-filters";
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

vi.mock("../WatchlistCatalystDigest", () => ({
  WatchlistCatalystDigest: () => null,
}));

vi.mock("../MarketBriefPanel", () => ({
  MarketBriefPanel: () => null,
}));

import { NewsView } from "../NewsView";

const SAMPLE_NEWS: LiveMarketNewsItem[] = [
  {
    id: "news-1",
    title: "Laba Bersih Bank BBCA Tumbuh Solid Sepanjang Kuartal Ini",
    summary: "Pertumbuhan kredit menopang profitabilitas emiten perbankan.",
    link: "https://example.com/bbca",
    publisher: "CNBC Indonesia",
    publishedAt: new Date().toISOString(),
    publishedWib: "Hari ini, 10:00 WIB",
    category: "CORPORATE",
    sentiment: "BULLISH",
    tickers: ["BBCA"],
  },
  {
    id: "news-2",
    title: "Harga Batubara Terkoreksi Tekan Saham Energi ADRO",
    summary: "Pelemahan harga komoditas global membebani sektor energi.",
    link: "https://example.com/adro",
    publisher: "Kontan",
    publishedAt: new Date().toISOString(),
    publishedWib: "Hari ini, 11:00 WIB",
    category: "COMMODITIES",
    sentiment: "BEARISH",
    tickers: ["ADRO"],
  },
];

describe("NewsView filter persistence and reset", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/?mode=berita");
  });

  it("persists category and sentiment selections across remount via sessionStorage and URL", async () => {
    const { unmount } = render(
      <NewsView
        provider="yahoo"
        liveNewsItems={SAMPLE_NEWS}
        onSelectStockFromNews={vi.fn()}
        hideEmbeddedTicker
      />
    );

    const corporateTab = screen.getByRole("tab", { name: /Korporasi/i });
    fireEvent.click(corporateTab);

    fireEvent.click(screen.getByRole("button", { name: /Sentimen:/i }));
    fireEvent.click(screen.getByRole("option", { name: /Positif/i }));

    expect(window.location.search).toContain("ncat=CORPORATE");
    expect(window.location.search).toContain("nsent=BULLISH");
    expect(window.sessionStorage.getItem(NEWS_FILTERS_STORAGE_KEY)).toContain("CORPORATE");

    expect(
      screen.getByText(/Laba Bersih Bank BBCA Tumbuh Solid Sepanjang Kuartal Ini/i)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByText(/Harga Batubara Terkoreksi Tekan Saham Energi ADRO/i)
      ).not.toBeInTheDocument();
    });

    unmount();

    render(
      <NewsView
        provider="yahoo"
        liveNewsItems={SAMPLE_NEWS}
        onSelectStockFromNews={vi.fn()}
        hideEmbeddedTicker
      />
    );

    expect(screen.getByRole("tab", { name: /Korporasi/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    const sentimentTriggerAfterReload = screen.getByRole("button", {
      name: /Sentimen:\s*Positif/i,
    });
    expect(sentimentTriggerAfterReload).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Hapus filter sentimen" })
    ).toBeInTheDocument();

    fireEvent.click(sentimentTriggerAfterReload);
    expect(screen.getByRole("option", { name: /Positif/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("shows empty state with Reset filter when filter matches zero stories and restores all on reset", async () => {
    render(
      <NewsView
        provider="yahoo"
        liveNewsItems={SAMPLE_NEWS}
        onSelectStockFromNews={vi.fn()}
        hideEmbeddedTicker
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: /Korporasi/i }));
    fireEvent.click(screen.getByRole("button", { name: /Sentimen:/i }));
    fireEvent.click(screen.getByRole("option", { name: /Negatif/i }));

    expect(
      screen.getByText(/Tidak ada berita terkini yang cocok dengan filter pencarian Anda/i)
    ).toBeInTheDocument();

    const resetBtn = screen.getByRole("button", { name: /Reset filter/i });
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Harga Batubara Terkoreksi Tekan Saham Energi ADRO/i)
      ).toBeInTheDocument();
    });
  });
});
