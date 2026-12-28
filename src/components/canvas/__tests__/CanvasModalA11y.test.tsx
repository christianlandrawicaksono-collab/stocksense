import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  buildCanvasLedger,
  createEmptyBoard,
  type CanvasEvidenceStatus,
  type CanvasNode,
} from "@/lib/research-canvas";
import { CanvasLedgerOverlay } from "../CanvasLedgerOverlay";
import { CanvasSearchModal } from "../CanvasSearchModal";

function buildFixtureNode(): CanvasNode {
  return {
    id: "n-stock-bbca",
    type: "stock",
    x: 0,
    y: 0,
    width: 260,
    zIndex: 1,
    ticker: "BBCA",
    name: "Bank Central Asia",
    sector: "Keuangan",
    range: "3Bl",
    createdAt: "2026-12-28T00:00:00.000Z",
    evidenceStatus: "verified",
  };
}

function LedgerHarness({
  initialTickerFilter = null,
  onCloseSpy,
  onTickerFilterSpy,
}: {
  initialTickerFilter?: string | null;
  onCloseSpy: () => void;
  onTickerFilterSpy: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<CanvasEvidenceStatus | "all">("all");
  const [tickerFilter, setTickerFilter] = useState<string | null>(initialTickerFilter);
  const node = buildFixtureNode();
  const board = { ...createEmptyBoard("Riset Perbankan", "warm"), nodes: [node] };
  const ledger = buildCanvasLedger(board);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Buka Ledger
      </button>
      <CanvasLedgerOverlay
        isOpen={open}
        isWarm={true}
        boardTitle={board.title}
        ledger={ledger}
        quotes={{}}
        activeStatusFilter={statusFilter}
        onChangeStatusFilter={setStatusFilter}
        activeTickerFilter={tickerFilter}
        onChangeTickerFilter={(next) => {
          onTickerFilterSpy(next);
          setTickerFilter(next);
        }}
        onFocusNodeOnCanvas={() => {}}
        onClose={() => {
          onCloseSpy();
          setOpen(false);
        }}
      />
    </div>
  );
}

function SearchHarness({ onCloseSpy }: { onCloseSpy: () => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const node = buildFixtureNode();

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Buka Search
      </button>
      <CanvasSearchModal
        isOpen={open}
        isWarm={true}
        shouldReduceMotion={true}
        query={query}
        results={[node]}
        onChangeQuery={setQuery}
        onFocusNode={() => {}}
        onClose={() => {
          onCloseSpy();
          setOpen(false);
        }}
      />
    </div>
  );
}

describe("Canvas modal A11y (focus trap, restore, layered Escape)", () => {
  it("clears ticker filter first on Escape, traps Tab, and restores focus to trigger in CanvasLedgerOverlay", () => {
    const onCloseSpy = vi.fn();
    const onTickerFilterSpy = vi.fn();

    render(
      <LedgerHarness
        initialTickerFilter="BBCA"
        onCloseSpy={onCloseSpy}
        onTickerFilterSpy={onTickerFilterSpy}
      />
    );

    const trigger = screen.getByRole("button", { name: "Buka Ledger" });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: /The Ledger/i });
    const searchInput = screen.getByPlaceholderText(/Cari bukti, sumber/i);
    expect(searchInput).toHaveFocus();

    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])")
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    first.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();

    fireEvent.keyDown(window, { key: "Tab" });
    expect(first).toHaveFocus();

    // First Escape clears active ticker filter without closing dialog
    const firstEscape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    act(() => {
      window.dispatchEvent(firstEscape);
    });
    expect(firstEscape.defaultPrevented).toBe(true);
    expect(onTickerFilterSpy).toHaveBeenCalledWith(null);
    expect(onCloseSpy).not.toHaveBeenCalled();

    // Second Escape closes dialog and restores focus to the trigger button
    const secondEscape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    act(() => {
      window.dispatchEvent(secondEscape);
    });
    expect(secondEscape.defaultPrevented).toBe(true);
    expect(onCloseSpy).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveFocus();
  });

  it("sets aria-modal, traps Tab, closes on Escape from close button, and restores focus in CanvasSearchModal", () => {
    const onCloseSpy = vi.fn();
    render(<SearchHarness onCloseSpy={onCloseSpy} />);

    const trigger = screen.getByRole("button", { name: "Buka Search" });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Cari kartu di papan Canvas" });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const input = screen.getByPlaceholderText(/Cari kode saham, berita/i);
    const closeBtn = screen.getByRole("button", { name: "Tutup pencarian papan" });
    const resultBtn = screen.getByRole("button", { name: /BBCA/i });
    expect(input).toHaveFocus();

    resultBtn.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(input).toHaveFocus();

    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(resultBtn).toHaveFocus();

    closeBtn.focus();
    const esc = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    act(() => {
      window.dispatchEvent(esc);
    });
    expect(esc.defaultPrevented).toBe(true);
    expect(onCloseSpy).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveFocus();
  });
});
