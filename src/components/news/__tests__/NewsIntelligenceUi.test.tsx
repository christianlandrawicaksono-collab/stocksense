import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEpistemicMeta } from "@/lib/epistemic";
import type { LiveMarketBrief } from "@/lib/news-brief";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => ({
    pinNewsToCanvas: vi.fn(),
  }),
}));

vi.mock("@/lib/market-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/market-data")>();
  return {
    ...actual,
    getCatalystsLedger: vi.fn().mockResolvedValue({
      provider: "yahoo",
      events: [],
      isFallback: false,
      timestamp: "2026-12-16T08:00:00.000Z",
    }),
  };
});

vi.mock("@/components/terminal/WorldGlobe3D", () => ({
  WorldGlobe3D: () => <div data-testid="mock-world-globe-3d" />,
}));

import { MarketBriefPanel } from "../MarketBriefPanel";
import { NewsReaderDrawer } from "../NewsReaderDrawer";
import { NewsWorldScrollytelling } from "../NewsWorldScrollytelling";

const SAMPLE_STORY: LiveMarketNewsItem = {
  id: "story-bi-1",
  title: "BI-Rate Tahan di 6,00%, Saham Perbankan Big Caps Menguat",
  summary: "Keputusan Bank Indonesia menjaga stabilitas nilai tukar Rupiah.",
  link: "https://example.com/bi-rate",
  publisher: "Kontan",
  publishedAt: "2026-12-16T07:00:00.000Z",
  publishedWib: "16 Des 2026, 14.00 WIB",
  category: "MONETARY_CURRENCY",
  sentiment: "BULLISH",
  tickers: ["BBCA", "BMRI"],
};

const SAMPLE_MACRO: MarketTickerItem[] = [
  { symbol: "IHSG", name: "IHSG", value: "7.360,10", change: 0.72, isPositive: true },
  { symbol: "USD/IDR", name: "USD/IDR", value: "15.830", change: -0.2, isPositive: true },
  { symbol: "S&P 500", name: "S&P 500", value: "5.910,00", change: 0.55, isPositive: true },
  { symbol: "US 10Y", name: "US 10Y", value: "4,24%", change: -0.9, isPositive: false },
  { symbol: "DXY", name: "DXY", value: "104,15", change: -0.15, isPositive: false },
  { symbol: "EIDO", name: "EIDO", value: "$21,70", change: 0.92, isPositive: true },
];

describe("Paket 20 News Intelligence, Audio Desk & FT Pulse UI", () => {
  const originalSpeech = window.speechSynthesis;
  const originalUtterance = window.SpeechSynthesisUtterance;

  beforeEach(() => {
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  });

  afterEach(() => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: originalSpeech,
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      writable: true,
      value: originalUtterance,
    });
    vi.unstubAllGlobals();
  });

  it("renders Editorial Impact Strip in NewsReaderDrawer and hides Audio button when SpeechSynthesis is unsupported", () => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: undefined,
    });

    render(
      <NewsReaderDrawer
        story={SAMPLE_STORY}
        storyIndex={0}
        totalStories={3}
        watchlistSet={new Set(["BBCA"])}
        quotes={{
          BBCA: {
            ticker: "BBCA",
            name: "Bank Central Asia Tbk",
            price: 10200,
            change: 150,
            changePercent: 1.5,
            previousClose: 10050,
            lastUpdated: "14:00 WIB",
            marketState: "OPEN",
            isFallback: false,
          },
          BMRI: {
            ticker: "BMRI",
            name: "Bank Mandiri Tbk",
            price: 6600,
            change: 50,
            changePercent: 0.76,
            previousClose: 6550,
            lastUpdated: "14:00 WIB",
            marketState: "OPEN",
            isFallback: false,
          },
        }}
        onClose={vi.fn()}
        onNavigateStory={vi.fn()}
        onSelectStockFromNews={vi.fn()}
      />
    );

    expect(screen.getByText("Editorial Impact Strip")).toBeTruthy();
    expect(screen.getByText("Likuiditas, Suku Bunga & Kurs")).toBeTruthy();
    expect(screen.getByText(/Ringkas \(<1 mnt\)/)).toBeTruthy();
    expect(screen.queryByText("Sintesis Otomatis")).toBeNull();
    expect(screen.queryByLabelText("Putar audio ringkasan berita")).toBeNull();
  });

  it("plays and stops article audio and Audio Morning Desk when Web SpeechSynthesis is available", () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    const pauseMock = vi.fn();

    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        pause: pauseMock,
        resume: vi.fn(),
        getVoices: () => [{ lang: "id-ID", name: "Google Bahasa Indonesia" }],
      },
    });
    class MockUtterance {
      text: string;
      lang = "";
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: MockUtterance,
    });

    const brief: LiveMarketBrief = {
      headline: "Pagi BEI Menguat",
      summary: "Saham perbankan memimpin penguatan IHSG di pembukaan.",
      sentimentCounts: { bullish: 5, bearish: 1, neutral: 2 },
      dominantCategory: "Moneter & Kurs",
      topTickers: ["BBCA", "BMRI"],
      source: "deterministic",
      epistemic: createEpistemicMeta({
        tier: "media_claim",
        sourceLabel: "Feed RSS",
      }),
    };

    render(
      <MarketBriefPanel
        activeBrief={brief}
        liveNewsItems={[SAMPLE_STORY]}
        macroTickers={SAMPLE_MACRO}
        todayNewsCount={1}
        selectedTickerFilter={null}
        isExpanded={false}
        onToggleExpanded={vi.fn()}
        onToggleBriefTicker={vi.fn()}
        onOpenStoryPreview={vi.fn()}
      />
    );

    const playBtn = screen.getByRole("button", { name: /Dengar Brief/i });
    fireEvent.click(playBtn);
    expect(speakMock).toHaveBeenCalledTimes(1);

    const stopBtn = screen.getByRole("button", { name: "Hentikan Audio Morning Desk" });
    fireEvent.click(stopBtn);
    expect(cancelMock).toHaveBeenCalled();
  });

  it("renders Regional Market Pulse FT micro-bars inside NewsWorldScrollytelling chapters", () => {
    render(
      <NewsWorldScrollytelling
        globalItems={[]}
        domesticItems={[SAMPLE_STORY]}
        macroTickers={SAMPLE_MACRO}
        isLoading={false}
        isFallback={false}
        updatedAtWib="16 Des 2026, 14.00 WIB"
        onRefresh={vi.fn()}
        onSelectBeiStock={vi.fn()}
        onAskAiGlobalNews={vi.fn()}
        onJumpToEditorial={vi.fn()}
      />
    );

    expect(screen.getAllByText(/Denyut Kawasan · FT Pulse/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("S&P 500").length).toBeGreaterThan(0);
    expect(screen.getAllByText("EIDO").length).toBeGreaterThan(0);
  });
});
