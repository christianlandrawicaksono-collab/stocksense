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

  it("exposes dialog/tablist/search a11y semantics, closes on unprevented Escape, and keeps warm contrast on custom tickers", () => {
    const onClose = vi.fn();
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
        onClose={onClose}
      />
    );

    expect(
      screen.getByRole("dialog", { name: /Tambah kartu ke Canvas/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tablist", { name: /Jenis kartu Canvas/i })
    ).toBeInTheDocument();

    const stockTab = screen.getByRole("tab", { name: /Saham/i });
    const newsTab = screen.getByRole("tab", { name: /Berita/i });
    expect(stockTab).toHaveAttribute("aria-selected", "true");
    expect(newsTab).toHaveAttribute("aria-selected", "false");

    const searchInput = screen.getByRole("textbox", {
      name: /Cari kartu untuk ditambahkan ke Canvas/i,
    });
    fireEvent.change(searchInput, { target: { value: "XYZZ" } });

    const warmCustom = screen.getByText("+ XYZZ");
    expect(warmCustom.className).toContain("text-[#0D7680]");
    expect(warmCustom.className).not.toContain("text-[#2DD4BF]");

    fireEvent.click(newsTab);
    expect(stockTab).toHaveAttribute("aria-selected", "false");
    expect(newsTab).toHaveAttribute("aria-selected", "true");

    const preventedEvent = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    });
    preventedEvent.preventDefault();
    window.dispatchEvent(preventedEvent);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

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
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: /Saham/i }));
    const obsidianCustom = screen.getByText("+ XYZZ");
    expect(obsidianCustom.className).toContain("text-[#2DD4BF]");
  });
});
