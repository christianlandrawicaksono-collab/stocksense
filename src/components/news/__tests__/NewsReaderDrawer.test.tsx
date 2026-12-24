import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveMarketNewsItem } from "@/types/market";

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => ({
    pinNewsToCanvas: vi.fn(),
  }),
}));

const getCatalystsLedgerMock = vi.fn().mockResolvedValue({
  provider: "yahoo",
  events: [],
  isFallback: false,
  timestamp: "2026-12-15T02:00:00.000Z",
});

vi.mock("@/lib/market-data", () => ({
  getCatalystsLedger: (...args: unknown[]) => getCatalystsLedgerMock(...args),
}));

import { NewsReaderDrawer } from "../NewsReaderDrawer";

const BASE_STORY: LiveMarketNewsItem = {
  id: "story-bbca-1",
  title: "Kredit Perbankan Tumbuh Solid Menopang BBCA",
  summary: "Pertumbuhan kredit korporasi mendorong kinerja laba bersih.",
  link: "https://example.com/bbca-news",
  publisher: "CNBC Indonesia",
  publishedAt: "2026-12-15T01:30:00.000Z",
  publishedWib: "15 Des 2026, 08.30 WIB",
  category: "CORPORATE",
  sentiment: "BULLISH",
  tickers: ["BBCA", "BMRI"],
};

describe("NewsReaderDrawer keyboard guards, focus trap, and catalyst caching", () => {
  const originalSpeechSynthesis = window.speechSynthesis;
  const originalSpeechSynthesisUtterance = window.SpeechSynthesisUtterance;

  beforeEach(() => {
    getCatalystsLedgerMock.mockClear();
  });

  afterEach(() => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: originalSpeechSynthesis,
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      writable: true,
      value: originalSpeechSynthesisUtterance,
    });
  });

  it("ignores browser Alt+Arrow navigation shortcuts while allowing plain Arrow navigation", () => {
    const onNavigateStory = vi.fn();
    render(
      <NewsReaderDrawer
        story={BASE_STORY}
        storyIndex={1}
        totalStories={3}
        watchlistSet={new Set()}
        onClose={vi.fn()}
        onNavigateStory={onNavigateStory}
        onSelectStockFromNews={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
    fireEvent.keyDown(window, { key: "ArrowRight", ctrlKey: true });
    fireEvent.keyDown(window, { key: "ArrowLeft", metaKey: true });
    expect(onNavigateStory).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNavigateStory).toHaveBeenCalledWith("next");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onNavigateStory).toHaveBeenCalledWith("prev");
  });

  it("traps Tab focus inside the modal drawer and avoids re-fetching catalysts when story reference updates with same id", async () => {
    const { rerender } = render(
      <NewsReaderDrawer
        story={BASE_STORY}
        storyIndex={1}
        totalStories={3}
        watchlistSet={new Set()}
        onClose={vi.fn()}
        onNavigateStory={vi.fn()}
        onSelectStockFromNews={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(getCatalystsLedgerMock).toHaveBeenCalledTimes(1);
    });

    // Re-render with a fresh object reference representing a background poll for the same story
    rerender(
      <NewsReaderDrawer
        story={{ ...BASE_STORY }}
        storyIndex={1}
        totalStories={3}
        watchlistSet={new Set()}
        onClose={vi.fn()}
        onNavigateStory={vi.fn()}
        onSelectStockFromNews={vi.fn()}
      />
    );

    expect(getCatalystsLedgerMock).toHaveBeenCalledTimes(1);

    const closeBtn = screen.getByRole("button", { name: /Tutup panel pratinjau berita/i });
    const nextBtn = screen.getByRole("button", { name: /Berikutnya/i });

    closeBtn.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(nextBtn);

    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);
  });

  it("handles catalyst fetch rejection gracefully without staying stuck in loading state", async () => {
    getCatalystsLedgerMock.mockRejectedValueOnce(new Error("offline"));

    render(
      <NewsReaderDrawer
        story={{
          ...BASE_STORY,
          id: "story-reject-1",
          title: "Pembaruan Operasional Harian ADRO",
          summary: "Ringkasan operasional rutin tanpa agenda aksi korporasi.",
          tickers: ["ADRO"],
        }}
        storyIndex={0}
        totalStories={1}
        watchlistSet={new Set()}
        onClose={vi.fn()}
        onNavigateStory={vi.fn()}
        onSelectStockFromNews={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/Belum ada jadwal dividen, RUPS, atau rilis laba terdekat/i)
    ).toBeInTheDocument();
  });

  it("stops speech synthesis when Escape closes the drawer", () => {
    const cancelMock = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: {
        cancel: cancelMock,
        pause: vi.fn(),
        resume: vi.fn(),
        speak: vi.fn(),
        getVoices: vi.fn().mockReturnValue([]),
      },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      writable: true,
      value: class MockUtterance {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
    const onClose = vi.fn();

    render(
      <NewsReaderDrawer
        story={{ ...BASE_STORY, id: "story-escape-tts" }}
        storyIndex={0}
        totalStories={1}
        watchlistSet={new Set()}
        onClose={onClose}
        onNavigateStory={vi.fn()}
        onSelectStockFromNews={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancelMock).toHaveBeenCalled();
  });
});
