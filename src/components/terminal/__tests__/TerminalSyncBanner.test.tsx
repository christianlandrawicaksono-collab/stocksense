import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TerminalSyncBanner } from "../TerminalSyncBanner";

describe("TerminalSyncBanner", () => {
  it("renders nothing when there are no sync or market errors", () => {
    const { container } = render(
      <TerminalSyncBanner
        syncError={null}
        marketError={null}
        onRetryCloud={vi.fn()}
        onRetryMarket={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows cloud sync error banner and invokes onRetryCloud when Ulangi Sync is clicked", () => {
    const onRetryCloud = vi.fn();
    render(
      <TerminalSyncBanner
        syncError="Gagal terhubung ke database cloud."
        marketError={null}
        onRetryCloud={onRetryCloud}
        onRetryMarket={vi.fn()}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Sinkronisasi Cloud:");
    expect(screen.getByText(/Gagal terhubung ke database cloud/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole("button", { name: /Ulangi Sync/i });
    fireEvent.click(retryBtn);
    expect(onRetryCloud).toHaveBeenCalledTimes(1);
  });

  it("shows market data error banner, invokes onRetryMarket, and respects disabled retrying flags", () => {
    const onRetryMarket = vi.fn();
    const { rerender } = render(
      <TerminalSyncBanner
        syncError={null}
        marketError="Koneksi Yahoo Finance bermasalah"
        onRetryCloud={vi.fn()}
        onRetryMarket={onRetryMarket}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Data Pasar:");
    const retryMarketBtn = screen.getByRole("button", { name: /Muat Ulang Data/i });
    fireEvent.click(retryMarketBtn);
    expect(onRetryMarket).toHaveBeenCalledTimes(1);

    rerender(
      <TerminalSyncBanner
        syncError="Timeout"
        marketError="Koneksi Yahoo Finance bermasalah"
        isRetryingCloud
        isRetryingMarket
        onRetryCloud={vi.fn()}
        onRetryMarket={onRetryMarket}
      />
    );

    expect(screen.getByRole("button", { name: /Ulangi Sync/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Muat Ulang Data/i })).toBeDisabled();
  });
});
