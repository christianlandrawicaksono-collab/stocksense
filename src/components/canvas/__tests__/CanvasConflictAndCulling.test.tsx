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

function buildTestWorkspace(): CanvasWorkspaceState {
  return {
    version: 1,
    activeBoardId: "board-test",
    boards: [
      {
        version: 1,
        id: "board-test",
        title: "Papan Uji Culling & Konflik",
        theme: "warm",
        viewport: { x: 0, y: 0, zoom: 1 },
        updatedAt: "2026-04-01T10:00:00.000Z",
        nodes: [
          {
            id: "note-visible",
            type: "note",
            title: "Kartu Dalam Viewport",
            body: "Tesis utama di dalam layar.",
            tone: "ivory",
            x: 160,
            y: 120,
            width: 240,
            height: 150,
            zIndex: 1,
            evidenceStatus: "verified",
          },
          {
            id: "note-offscreen",
            type: "note",
            title: "Kartu Jauh Di Luar Viewport",
            body: "Seharusnya ter-cull dari DOM.",
            tone: "slate",
            x: 8800,
            y: 6400,
            width: 240,
            height: 150,
            zIndex: 2,
            evidenceStatus: "claim",
          },
        ],
        edges: [],
      },
    ],
  };
}

describe("ResearchCanvasWorkspace conflict resolution and viewport culling", () => {
  beforeEach(() => {
    const ws = buildTestWorkspace();
    mockUserCloudState.canvasWorkspace = ws;
    mockUserCloudState.canvasConflict = null;
    mockUserCloudState.saveCanvasWorkspace.mockReset();
    mockUserCloudState.resolveCanvasConflictWithCloud.mockReset();
    mockUserCloudState.forceSaveCanvasConflictLocal.mockReset();
  });

  it("culls far off-screen cards outside the viewport overscan while rendering visible cards", () => {
    render(
      <ResearchCanvasWorkspace
        provider="illustrative"
        quotes={{}}
        liveNewsItems={[]}
      />
    );

    expect(screen.getByDisplayValue("Kartu Dalam Viewport")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Kartu Jauh Di Luar Viewport")).not.toBeInTheDocument();
  });

  it("renders conflict banner on 409 conflict and calls resolve or force overwrite handlers", () => {
    const serverWs = buildTestWorkspace();
    mockUserCloudState.canvasConflict = {
      serverWorkspace: serverWs,
      serverUpdatedAt: "2026-04-01T10:05:00.000Z",
    };

    render(
      <ResearchCanvasWorkspace
        provider="illustrative"
        quotes={{}}
        liveNewsItems={[]}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/Konflik Sinkronisasi Cloud/i);

    fireEvent.click(screen.getByRole("button", { name: /Muat Versi Cloud/i }));
    expect(mockUserCloudState.resolveCanvasConflictWithCloud).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Timpa dengan Lokal/i }));
    expect(mockUserCloudState.forceSaveCanvasConflictLocal).toHaveBeenCalledTimes(1);
  });
});
