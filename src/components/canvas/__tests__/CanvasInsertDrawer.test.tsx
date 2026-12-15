import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const searchStocksMock = vi.fn().mockResolvedValue([
  {
    ticker: "MAPA",
    name: "MAP Aktif Adiperkasa Tbk",
    sector: "Konsumer Siklikal",
    isDefaultWatchlist: false,
  },
]);

vi.mock("@/lib/market-data", () => ({
  searchStocks: (...args: unknown[]) => searchStocksMock(...args),
}));

import { CanvasInsertDrawer } from "../CanvasInsertDrawer";

describe("CanvasInsertDrawer warm scrollbar & debounced live stock search", () => {
  beforeEach(() => {
    searchStocksMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses warm-scroll on warm board theme and terminal-scroll on obsidian theme", () => {
    const { rerender } = render(
      <CanvasInsertDrawer
        isOpen
        initialTab="stock"
        boardTheme="warm"
        provider="illustrative"
        quotes={{}}
        liveNewsItems={[]}
        pinnedTickers={new Set()}
        pinnedArticleIds={new Set()}
        pinnedMacroSymbols={new Set()}
        pinnedVideoIds={new Set()}
        onAddStock={vi.fn()}
        onAddNews={vi.fn()}
        onAddMacro={vi.fn()}
        onAddVideo={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const resultsBox = screen.getByTestId("canvas-insert-results");
    expect(resultsBox).toHaveClass("warm-scroll");
    expect(resultsBox).not.toHaveClass("terminal-scroll");

    rerender(
      <CanvasInsertDrawer
        isOpen
        initialTab="stock"
        boardTheme="obsidian"
        provider="illustrative"
        quotes={{}}
        liveNewsItems={[]}
        pinnedTickers={new Set()}
        pinnedArticleIds={new Set()}
        pinnedMacroSymbols={new Set()}
        pinnedVideoIds={new Set()}
        onAddStock={vi.fn()}
        onAddNews={vi.fn()}
        onAddMacro={vi.fn()}
        onAddVideo={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId("canvas-insert-results")).toHaveClass("terminal-scroll");
  });

  it("fetches debounced remote IDX search results by company name when provider is yahoo", async () => {
    vi.useFakeTimers();

    render(
      <CanvasInsertDrawer
        isOpen
        initialTab="stock"
        boardTheme="warm"
        provider="yahoo"
        quotes={{}}
        liveNewsItems={[]}
        pinnedTickers={new Set()}
        pinnedArticleIds={new Set()}
        pinnedMacroSymbols={new Set()}
        pinnedVideoIds={new Set()}
        onAddStock={vi.fn()}
        onAddNews={vi.fn()}
        onAddMacro={vi.fn()}
        onAddVideo={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(/Cari kode IDX30\/LQ45/i);
    fireEvent.change(searchInput, { target: { value: "MAP Aktif" } });

    expect(screen.getByText(/Mencari emiten BEI/i)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(searchStocksMock).toHaveBeenCalledTimes(1);
    expect(searchStocksMock.mock.calls[0][0]).toBe("map aktif");
    expect(screen.getByText("MAPA")).toBeInTheDocument();
    expect(screen.getByText("MAP Aktif Adiperkasa Tbk")).toBeInTheDocument();
  });
});
