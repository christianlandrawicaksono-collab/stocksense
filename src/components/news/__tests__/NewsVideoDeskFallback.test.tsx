import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { YOUTUBE_READY_TIMEOUT_MS } from "@/lib/news-video";

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => ({
    canvasWorkspace: null,
    pinVideoToCanvas: vi.fn(),
  }),
}));

const mockDeskResponse = vi.hoisted(() => ({
  provider: "yahoo" as const,
  channels: [
    {
      channelSlug: "cnbc-indonesia" as const,
      channelId: "UCGN9JsnkvK05v2lnTI_-uGA",
      channelName: "CNBC Indonesia",
      livePageUrl: "https://www.youtube.com/@CNBC_ID/live",
      isLiveNow: false,
      liveVideoId: null,
      liveTitle: null,
      liveThumbnailUrl: null,
      videos: [],
    },
  ],
  videos: [
    {
      id: "uU4D4hPtgYU",
      channelId: "UCGN9JsnkvK05v2lnTI_-uGA",
      channelSlug: "cnbc-indonesia" as const,
      channelName: "CNBC Indonesia",
      title: "IHSG Uji Support Teknikal",
      description: "Liputan pasar modal terkini.",
      publishedAt: "2026-12-14T08:00:00.000Z",
      publishedWib: "Hari ini, 15:00 WIB",
      thumbnailUrl: "https://i.ytimg.com/vi/uU4D4hPtgYU/hqdefault.jpg",
      watchUrl: "https://www.youtube.com/watch?v=uU4D4hPtgYU",
      durationSeconds: 240,
      durationLabel: "04:00",
      isLive: false,
      matchedTickers: ["BBCA"],
    },
  ],
  isFallback: false,
  timestamp: "2026-12-14T08:00:00.000Z",
}));

vi.mock("@/lib/market-data", () => ({
  getNewsVideoDesk: vi.fn().mockResolvedValue(mockDeskResponse),
}));

import { NewsVideoDesk } from "../NewsVideoDesk";

describe("NewsVideoDesk onReady timeout & fallback UI", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows timeout fallback with retry & YouTube link when onReady never arrives, and clears on onReady", async () => {
    render(
      <NewsVideoDesk
        provider="yahoo"
        publisherGroup="ALL"
        liveNewsItems={[]}
        watchlistSet={new Set()}
        mode="archive"
      />
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });

    expect(screen.getByText(/Menghubungkan pemutar YouTube/i)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(YOUTUBE_READY_TIMEOUT_MS + 100);
    });

    expect(screen.getByRole("alert")).toHaveTextContent(/Pemutar video tidak dapat dimuat/i);
    expect(screen.getByRole("link", { name: /Tonton di YouTube/i })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=uU4D4hPtgYU"
    );

    fireEvent.click(screen.getByRole("button", { name: /Coba Muat Ulang/i }));
    expect(screen.getByText(/Menghubungkan pemutar YouTube/i)).toBeInTheDocument();

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://www.youtube-nocookie.com",
          data: JSON.stringify({ event: "onReady" }),
        })
      );
    });

    expect(screen.queryByText(/Menghubungkan pemutar YouTube/i)).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(YOUTUBE_READY_TIMEOUT_MS + 1000);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders human-friendly restriction message when YouTube emits onError 150", async () => {
    render(
      <NewsVideoDesk
        provider="yahoo"
        publisherGroup="ALL"
        liveNewsItems={[]}
        watchlistSet={new Set()}
        mode="archive"
      />
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://www.youtube-nocookie.com",
          data: JSON.stringify({ event: "onError", info: 150 }),
        })
      );
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      /menonaktifkan pemutaran sematan untuk video ini/i
    );
  });
});
