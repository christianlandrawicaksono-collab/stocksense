import { useEffect, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasConflictInfo } from "@/components/auth/UserDataProvider";
import type { CanvasWorkspaceState } from "@/lib/research-canvas";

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
  canvasWorkspace: null as CanvasWorkspaceState | null,
  canvasConflict: null as CanvasConflictInfo | null,
  saveCanvasWorkspace: vi.fn(),
  resolveCanvasConflictWithCloud: vi.fn(),
  forceSaveCanvasConflictLocal: vi.fn(),
};

vi.mock("@/components/auth/UserDataProvider", () => ({
  useUserCloudData: () => mockUserCloudState,
}));

vi.mock("@/lib/market-data", () => ({
  getNewsVideoDesk: vi.fn().mockResolvedValue({ videos: [] }),
  getHistory: vi.fn().mockResolvedValue({ points: [], isFallback: true }),
  getIllustrativeHistoryPoints: vi.fn().mockReturnValue([]),
}));

vi.mock("@/components/news/NewsReaderDrawer", () => ({
  NewsReaderDrawer: () => null,
}));

import { ResearchCanvasWorkspace } from "../ResearchCanvasWorkspace";

if (typeof window !== "undefined" && typeof window.PointerEvent === "undefined") {
  class PolyfillPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 1;
      this.pointerType = params.pointerType ?? "mouse";
    }
  }
  window.PointerEvent = PolyfillPointerEvent as unknown as typeof PointerEvent;
}

function buildMultiNodeWorkspace(): CanvasWorkspaceState {
  return {
    version: 1,
    activeBoardId: "board-marquee",
    boards: [
      {
        version: 1,
        id: "board-marquee",
        title: "Papan Marquee & Touch",
        theme: "warm",
        viewport: { x: 0, y: 0, zoom: 1 },
        updatedAt: "2026-12-14T10:00:00.000Z",
        nodes: [
          {
            id: "n1",
            type: "note",
            title: "Kartu Satu",
            body: "Isi satu",
            tone: "ivory",
            x: 100,
            y: 100,
            width: 240,
            zIndex: 1,
          },
          {
            id: "n2",
            type: "note",
            title: "Kartu Dua",
            body: "Isi dua",
            tone: "slate",
            x: 420,
            y: 120,
            width: 240,
            zIndex: 2,
          },
          {
            id: "n3",
            type: "note",
            title: "Kartu Tiga Jauh",
            body: "Isi tiga",
            tone: "emerald",
            x: 920,
            y: 520,
            width: 240,
            zIndex: 3,
          },
        ],
        edges: [],
      },
    ],
  };
}

function mockStageRect(stage: HTMLElement) {
  stage.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 1280,
      bottom: 800,
      width: 1280,
      height: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

function StatefulWorkspaceHarness() {
  const [, setTick] = useState(0);
  useEffect(() => {
    mockUserCloudState.saveCanvasWorkspace = vi.fn((next: CanvasWorkspaceState) => {
      mockUserCloudState.canvasWorkspace = next;
      setTick((t) => t + 1);
    });
  }, []);
  return <ResearchCanvasWorkspace provider="illustrative" quotes={{}} liveNewsItems={[]} />;
}

describe("ResearchCanvasWorkspace marquee multi-select and touch controls", () => {
  beforeEach(() => {
    mockUserCloudState.canvasWorkspace = buildMultiNodeWorkspace();
    mockUserCloudState.canvasConflict = null;
  });

  it("supports Shift+Drag marquee selection, wraps selected cards into a Zone, and supports multi-delete with Undo", () => {
    render(<StatefulWorkspaceHarness />);

    const stage = screen.getByTestId("canvas-stage");
    mockStageRect(stage);

    // Shift+Drag across (60, 60) -> (700, 360) selects Kartu Satu & Kartu Dua, excluding Kartu Tiga Jauh
    fireEvent.pointerDown(stage, {
      clientX: 60,
      clientY: 60,
      button: 0,
      shiftKey: true,
    });
    fireEvent.pointerMove(window, {
      clientX: 700,
      clientY: 360,
      button: 0,
      shiftKey: true,
    });

    expect(screen.getByTestId("canvas-marquee-box")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Aksi multi-seleksi kartu/i })).toHaveTextContent(
      "2 kartu"
    );

    fireEvent.pointerUp(window, { clientX: 700, clientY: 360, button: 0, shiftKey: true });
    expect(screen.queryByTestId("canvas-marquee-box")).not.toBeInTheDocument();

    // Wrap selected cards into a Zone
    fireEvent.click(screen.getByRole("button", { name: /Bungkus Zona/i }));
    expect(screen.getByDisplayValue("KLUSTER TESIS")).toBeInTheDocument();

    // Re-select via touch-friendly "Pilih Area" tool and multi-delete + Undo
    fireEvent.click(screen.getByRole("button", { name: "Pilih Area" }));
    fireEvent.pointerDown(stage, { clientX: 60, clientY: 60, button: 0 });
    fireEvent.pointerMove(window, { clientX: 700, clientY: 360, button: 0 });
    fireEvent.pointerUp(window, { clientX: 700, clientY: 360, button: 0 });

    const multiBar = screen.getByRole("region", { name: /Aksi multi-seleksi kartu/i });
    fireEvent.click(multiBar.querySelector('button[title*="Hapus"]') as HTMLElement);

    expect(screen.queryByDisplayValue("Kartu Satu")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("Kartu Dua")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Kartu Tiga Jauh")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Urungkan" }));
    expect(screen.getByDisplayValue("Kartu Satu")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Kartu Dua")).toBeInTheDocument();
  });

  it("exposes mobile rail expand button when collapsed so touch users can toggle labels", () => {
    render(<StatefulWorkspaceHarness />);

    const openRailBtn = screen.getByRole("button", { name: "Buka panel alat" });
    fireEvent.click(openRailBtn);
    expect(screen.getByRole("button", { name: "Lepas kunci panel samping" })).toBeInTheDocument();
  });
});
