"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity, Newspaper, Search, StickyNote, TrendingUp, Video, X } from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { NewsReaderDrawer } from "@/components/news/NewsReaderDrawer";
import { downloadCanvasPng, downloadCanvasSvg } from "@/lib/canvas-export";
import { createEpistemicMeta, toDefaultEvidenceTier } from "@/lib/epistemic";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { NewsVideoDeskResponse, NewsVideoItem } from "@/lib/news-video";
import type { CanvasSharedSnapshotSummary } from "@/lib/user-data-server";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import {
  addMacroNodeToBoard,
  addNewsNodeToBoard,
  addStockNodeToBoard,
  addVideoNodeToBoard,
  bringNodeToFrontNormalized,
  buildCanvasLedger,
  clampCanvasZoom,
  computeAlignmentSnap,
  computeCatenaryPath,
  computeFitViewport,
  computeFocusNodeViewport,
  computeOffScreenDirectionalClusters,
  createBoardFromTemplate,
  createEmptyBoard,
  createStarterInvestigationBoard,
  findNextPlacement,
  generateCanvasId,
  getEstimatedNodeHeight,
  getNodePinAnchor,
  getNodesInsideZone,
  inferNodeEvidenceStatus,
  MAX_CANVAS_BOARDS,
  MAX_CANVAS_EDGES_PER_BOARD,
  MAX_CANVAS_NODES_PER_BOARD,
  parseCanvasWorkspaceJson,
  screenToCanvas,
  searchBoardNodes,
  zoomViewportAroundPoint,
  type CanvasAlignmentGuide,
  type CanvasBoard,
  type CanvasBoardTemplateId,
  type CanvasEdge,
  type CanvasEvidenceStatus,
  type CanvasNewsNode,
  type CanvasNode,
  type CanvasViewport,
  type CanvasWorkspaceState,
  type OffScreenDirectionalCluster,
} from "@/lib/research-canvas";
import { CanvasNodeCard } from "./CanvasNodeCard";
import { CanvasInsertDrawer, type CanvasInsertTab } from "./CanvasInsertDrawer";
import { CanvasLeftRail } from "./CanvasLeftRail";
import { CanvasEdgeLayer } from "./CanvasEdgeLayer";
import { CanvasEdgeInspector } from "./CanvasEdgeInspector";
import { CanvasLedgerOverlay } from "./CanvasLedgerOverlay";
import { CanvasOverlaysAndMinimap } from "./CanvasOverlaysAndMinimap";
import {
  clampTilt,
  EVIDENCE_UI_META,
  FLYOUT_SPRING,
  RAIL_SPRING,
  REDUCED_TRANSITION,
  type CanvasToastState,
} from "./canvasConstants";

interface ResearchCanvasWorkspaceProps {
  provider: MarketProvider;
  quotes: Record<string, MarketQuote>;
  liveNewsItems: LiveMarketNewsItem[];
  macroTickers?: readonly MarketTickerItem[];
  requestedBoardId?: string | null;
  onActiveBoardChange?: (boardId: string) => void;
  onOpenTickerInTerminal?: (ticker: string) => void;
}

type DragInteraction =
  | {
      kind: "pan";
      startClientX: number;
      startClientY: number;
      startViewport: CanvasViewport;
    }
  | {
      kind: "node";
      nodeId: string;
      startClientX: number;
      startClientY: number;
      lastClientX: number;
      lastClientY: number;
      startX: number;
      startY: number;
      attachedChildren: Array<{ id: string; startX: number; startY: number }>;
      moved: boolean;
      beforeSnapshot: CanvasWorkspaceState;
    }
  | {
      kind: "resize-zone";
      nodeId: string;
      startClientX: number;
      startClientY: number;
      startWidth: number;
      startHeight: number;
      moved: boolean;
      beforeSnapshot: CanvasWorkspaceState;
    }
  | {
      kind: "connect-drag";
      fromNodeId: string;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: "pinch";
      startDistance: number;
      startViewport: CanvasViewport;
      startMidX: number;
      startMidY: number;
    };

export const ResearchCanvasWorkspace: React.FC<ResearchCanvasWorkspaceProps> = ({
  provider,
  quotes,
  liveNewsItems,
  macroTickers = [],
  requestedBoardId = null,
  onActiveBoardChange,
  onOpenTickerInTerminal,
}) => {
  const {
    isAuthenticated,
    isSessionPending,
    syncStatus,
    customWatchlist,
    bookmarkedItems,
    toggleBookmark,
    canvasWorkspace: storedWorkspace,
    saveCanvasWorkspace,
  } = useUserCloudData();

  const bookmarkedIds = useMemo(
    () => new Set(bookmarkedItems.map((b) => b.id)),
    [bookmarkedItems]
  );

  // Starter fallback saat belum ada data di localStorage/cloud (murni derived, tanpa setState di useEffect)
  const fallbackStarterWorkspace = useMemo<CanvasWorkspaceState>(() => {
    const starterBoard = createStarterInvestigationBoard(liveNewsItems, quotes);
    return {
      version: 1,
      activeBoardId: starterBoard.id,
      boards: [starterBoard],
    };
  }, [liveNewsItems, quotes]);

  // Buffer lokal sementara saat drag/pan/zoom/ketik agar tidak memanggil JSON.stringify + localStorage.setItem di tiap frame
  const [draftWorkspace, setDraftWorkspace] = useState<CanvasWorkspaceState | null>(null);
  const dirtyWorkspaceRef = useRef<CanvasWorkspaceState | null>(null);
  const persistDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistedWorkspace =
    storedWorkspace && storedWorkspace.boards.length > 0
      ? storedWorkspace
      : fallbackStarterWorkspace;

  const workspace = draftWorkspace ?? persistedWorkspace;

  const [prevRequestedBoardId, setPrevRequestedBoardId] = useState<string | null>(
    requestedBoardId
  );
  const [boardNavOverrideId, setBoardNavOverrideId] = useState<string | null>(
    requestedBoardId
  );
  if (requestedBoardId !== prevRequestedBoardId) {
    setPrevRequestedBoardId(requestedBoardId);
    setBoardNavOverrideId(requestedBoardId);
  }

  const activeBoard = useMemo<CanvasBoard>(() => {
    const preferredId = boardNavOverrideId ?? workspace.activeBoardId;
    return (
      workspace.boards.find((b) => b.id === preferredId) ??
      workspace.boards.find((b) => b.id === workspace.activeBoardId) ??
      workspace.boards[0]
    );
  }, [boardNavOverrideId, workspace]);

  useEffect(() => {
    if (isSessionPending || syncStatus === "loading") return;
    if (requestedBoardId !== activeBoard.id) {
      onActiveBoardChange?.(activeBoard.id);
    }
  }, [
    isSessionPending,
    syncStatus,
    requestedBoardId,
    activeBoard.id,
    onActiveBoardChange,
  ]);

  const isWarm = activeBoard.theme === "warm";

  // Local transient UI states
  const stageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const interactionRef = useRef<DragInteraction | null>(null);
  const activeTouchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const workspaceRef = useRef<CanvasWorkspaceState>(workspace);
  const activeBoardRef = useRef<CanvasBoard>(activeBoard);

  useEffect(() => {
    workspaceRef.current = workspace;
    activeBoardRef.current = activeBoard;
  }, [workspace, activeBoard]);

  const [toolMode, setToolMode] = useState<"select" | "connect">("select");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectSourceNodeId, setConnectSourceNodeId] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [draggingZoneChildCount, setDraggingZoneChildCount] = useState<number>(0);
  const [dragTilt, setDragTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [liveWire, setLiveWire] = useState<{
    fromNodeId: string;
    toX: number;
    toY: number;
  } | null>(null);

  const shouldReduceMotion = useReducedMotion() ?? false;
  const [isRailHovered, setIsRailHovered] = useState(false);
  const [isRailFocused, setIsRailFocused] = useState(false);
  const [isRailPinned, setIsRailPinned] = useState(false);
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isBoardMenuOpen, setIsBoardMenuOpen] = useState(false);
  const [isShareFlyoutOpen, setIsShareFlyoutOpen] = useState(false);
  const [sharedSnapshots, setSharedSnapshots] = useState<CanvasSharedSnapshotSummary[]>([]);
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
  const [isPublishingSnapshot, setIsPublishingSnapshot] = useState(false);
  const [revokingSnapshotId, setRevokingSnapshotId] = useState<string | null>(null);
  const [copiedSnapshotId, setCopiedSnapshotId] = useState<string | null>(null);
  const [isRenamingBoard, setIsRenamingBoard] = useState(false);
  const [boardTitleDraft, setBoardTitleDraft] = useState("");
  const [insertDrawer, setInsertDrawer] = useState<{
    open: boolean;
    tab: CanvasInsertTab;
  }>({ open: false, tab: "stock" });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [boardSearchQuery, setBoardSearchQuery] = useState("");
  const [evidenceFilter, setEvidenceFilter] = useState<CanvasEvidenceStatus | "all">("all");
  const [isLedgerOpen, setIsLedgerOpen] = useState(false);
  const [ledgerTickerFilter, setLedgerTickerFilter] = useState<string | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<CanvasAlignmentGuide[]>([]);
  const [readerNewsStory, setReaderNewsStory] = useState<LiveMarketNewsItem | null>(null);
  const [videoDeskItems, setVideoDeskItems] = useState<NewsVideoItem[]>([]);

  // Lazy load video desk list sekali untuk Insert Drawer tab Video
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/news/videos", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<NewsVideoDeskResponse>) : null))
      .then((data) => {
        if (!controller.signal.aborted && data && Array.isArray(data.videos)) {
          setVideoDeskItems(data.videos);
        }
      })
      .catch(() => {
        // Non-blocking fallback: tab Video tetap aman kosong
      });
    return () => controller.abort();
  }, []);
  const [undoStack, setUndoStack] = useState<CanvasWorkspaceState[]>([]);
  const undoStackRef = useRef<CanvasWorkspaceState[]>([]);
  useEffect(() => {
    undoStackRef.current = undoStack;
  }, [undoStack]);
  const [redoStack, setRedoStack] = useState<CanvasWorkspaceState[]>([]);
  const redoStackRef = useRef<CanvasWorkspaceState[]>([]);
  useEffect(() => {
    redoStackRef.current = redoStack;
  }, [redoStack]);
  const [statusToast, setStatusToast] = useState<CanvasToastState | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 700,
  });

  const isCompactViewport = stageSize.width < 640;

  const isRailExpanded = isCompactViewport
    ? (isRailPinned || isRenamingBoard) && !isBoardMenuOpen && !isShareFlyoutOpen
    : isRailPinned ||
      isRailHovered ||
      isRailFocused ||
      isBoardMenuOpen ||
      isShareFlyoutOpen ||
      isRenamingBoard;

  const railTransition = shouldReduceMotion ? REDUCED_TRANSITION : RAIL_SPRING;
  const flyoutTransition = shouldReduceMotion ? REDUCED_TRANSITION : FLYOUT_SPRING;

  const handleRailMouseEnter = useCallback(() => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (interactionRef.current || draggingNodeId) return;
    if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
    hoverOpenTimerRef.current = setTimeout(() => {
      setIsRailHovered(true);
    }, 85);
  }, [draggingNodeId]);

  const handleRailMouseLeave = useCallback(() => {
    if (hoverOpenTimerRef.current) {
      clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setIsRailHovered(false);
    }, 170);
  }, []);

  const handleRailFocusCapture = useCallback(() => {
    setIsRailFocused(true);
  }, []);

  const handleRailBlurCapture = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const nextFocused = e.relatedTarget as Node | null;
    if (!nextFocused || !e.currentTarget.contains(nextFocused)) {
      setIsRailFocused(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    };
  }, []);

  // Track ukuran panggung untuk minimap & Fit All
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageSize({
        width: el.clientWidth || 1200,
        height: el.clientHeight || 700,
      });
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const flashToast = useCallback((message: string, options?: { canUndo?: boolean }) => {
    setStatusToast({ message, canUndo: options?.canUndo });
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const duration = statusToast.canUndo ? 7500 : 2600;
    const t = setTimeout(() => setStatusToast(null), duration);
    return () => clearTimeout(t);
  }, [statusToast]);

  const flushDirtyWorkspace = useCallback(() => {
    if (persistDebounceRef.current) {
      clearTimeout(persistDebounceRef.current);
      persistDebounceRef.current = null;
    }
    const dirty = dirtyWorkspaceRef.current;
    if (!dirty) return;
    dirtyWorkspaceRef.current = null;
    saveCanvasWorkspace(dirty);
    setDraftWorkspace(null);
  }, [saveCanvasWorkspace]);

  // Auto-flush perubahan draft saat berpindah halaman atau menutup tab
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (dirtyWorkspaceRef.current) {
        saveCanvasWorkspace(dirtyWorkspaceRef.current, { immediate: true });
        dirtyWorkspaceRef.current = null;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (persistDebounceRef.current) {
        clearTimeout(persistDebounceRef.current);
        persistDebounceRef.current = null;
      }
      if (dirtyWorkspaceRef.current) {
        saveCanvasWorkspace(dirtyWorkspaceRef.current, { immediate: true });
        dirtyWorkspaceRef.current = null;
      }
    };
  }, [saveCanvasWorkspace]);

  const commitWorkspace = useCallback(
    (
      next: CanvasWorkspaceState,
      options?: { recordUndo?: boolean; persist?: "immediate" | "debounced" | "memory" }
    ) => {
      const mode = options?.persist ?? "immediate";
      if (options?.recordUndo) {
        const prev = workspaceRef.current;
        const nextStack = [...undoStackRef.current.slice(-24), prev];
        undoStackRef.current = nextStack;
        setUndoStack(nextStack);
        redoStackRef.current = [];
        setRedoStack([]);
      }

      workspaceRef.current = next;
      const nextActive =
        next.boards.find((b) => b.id === next.activeBoardId) ?? next.boards[0];
      if (nextActive) {
        if (nextActive.id !== activeBoardRef.current.id) {
          setBoardNavOverrideId(nextActive.id);
        }
        activeBoardRef.current = nextActive;
      }

      if (mode === "memory") {
        if (persistDebounceRef.current) {
          clearTimeout(persistDebounceRef.current);
          persistDebounceRef.current = null;
        }
        dirtyWorkspaceRef.current = next;
        setDraftWorkspace(next);
        return;
      }

      if (mode === "debounced") {
        dirtyWorkspaceRef.current = next;
        setDraftWorkspace(next);
        if (persistDebounceRef.current) {
          clearTimeout(persistDebounceRef.current);
        }
        persistDebounceRef.current = setTimeout(() => {
          persistDebounceRef.current = null;
          const pending = dirtyWorkspaceRef.current;
          if (pending) {
            dirtyWorkspaceRef.current = null;
            saveCanvasWorkspace(pending);
            setDraftWorkspace(null);
          }
        }, 250);
        return;
      }

      if (persistDebounceRef.current) {
        clearTimeout(persistDebounceRef.current);
        persistDebounceRef.current = null;
      }
      dirtyWorkspaceRef.current = null;
      saveCanvasWorkspace(next);
      setDraftWorkspace(null);
    },
    [saveCanvasWorkspace]
  );

  const mutateActiveBoard = useCallback(
    (
      updater: (board: CanvasBoard) => CanvasBoard,
      options?: { recordUndo?: boolean; persist?: "immediate" | "debounced" | "memory" }
    ) => {
      const current = workspaceRef.current;
      const targetId = activeBoardRef.current.id;
      const nextBoards = current.boards.map((b) =>
        b.id === targetId ? updater(b) : b
      );
      commitWorkspace(
        {
          ...current,
          activeBoardId: targetId,
          boards: nextBoards,
        },
        options
      );
    },
    [commitWorkspace]
  );

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const current = workspaceRef.current;
    const previous = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    const nextRedo = [...redoStackRef.current.slice(-24), current];
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    commitWorkspace(previous, { persist: "immediate" });
    setStatusToast({ message: "Perubahan terakhir dibatalkan" });
  }, [commitWorkspace]);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const current = workspaceRef.current;
    const restored = stack[stack.length - 1];
    const nextRedo = stack.slice(0, -1);
    const nextUndo = [...undoStackRef.current.slice(-24), current];
    redoStackRef.current = nextRedo;
    undoStackRef.current = nextUndo;
    setRedoStack(nextRedo);
    setUndoStack(nextUndo);
    commitWorkspace(restored, { persist: "immediate" });
    setStatusToast({ message: "Perubahan dikembalikan (Redo)" });
  }, [commitWorkspace]);

  // Buat edge baru antara dua kartu (cegah self-loop & duplikat)
  const createEdgeBetween = useCallback(
    (fromNodeId: string, toNodeId: string) => {
      if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return;
      const board = activeBoardRef.current;
      const hasFrom = board.nodes.some((n) => n.id === fromNodeId);
      const hasTo = board.nodes.some((n) => n.id === toNodeId);
      if (!hasFrom || !hasTo) return;

      const existing = board.edges.find(
        (e) =>
          (e.fromNodeId === fromNodeId && e.toNodeId === toNodeId) ||
          (e.fromNodeId === toNodeId && e.toNodeId === fromNodeId)
      );
      if (existing) {
        setSelectedEdgeId(existing.id);
        setSelectedNodeId(null);
        flashToast("Tali antara kedua kartu ini sudah terhubung");
        return;
      }

      if (board.edges.length >= MAX_CANVAS_EDGES_PER_BOARD) {
        flashToast(`Maksimal ${MAX_CANVAS_EDGES_PER_BOARD} tali per papan`);
        return;
      }

      const newEdge: CanvasEdge = {
        id: generateCanvasId("edge"),
        fromNodeId,
        toNodeId,
        label: "Katalis → Dampak",
        tone: "red",
        directed: true,
        style: "solid",
      };

      mutateActiveBoard(
        (b) => ({
          ...b,
          updatedAt: new Date().toISOString(),
          edges: [...b.edges, newEdge],
        }),
        { recordUndo: true }
      );
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);
      flashToast("Tali merah terhubung — klik label untuk ubah tesis");
    },
    [flashToast, mutateActiveBoard]
  );

  // Wheel Zoom (non-passive agar halaman tidak ikut scroll saat zoom di Canvas)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "TEXTAREA" ||
          target.closest("[data-canvas-scrollable='true']"))
      ) {
        return;
      }
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      // Trackpad pinch atau Ctrl+Wheel = zoom halus; debounce 250ms ke localStorage agar 60 FPS
      const zoomFactor = e.deltaY < 0 ? 1.09 : 0.917;
      mutateActiveBoard(
        (board) => {
          const nextZoom = clampCanvasZoom(board.viewport.zoom * zoomFactor);
          return {
            ...board,
            viewport: zoomViewportAroundPoint(
              board.viewport,
              nextZoom,
              pointerX,
              pointerY
            ),
          };
        },
        { persist: "debounced" }
      );
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [mutateActiveBoard]);

  // Pointer Move & Up global untuk pan, drag node 2.5D, resize zone, dan tarik tali dari pin
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && activeTouchPointersRef.current.has(e.pointerId)) {
        activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      const interaction = interactionRef.current;
      if (!interaction) return;

      if (interaction.kind === "pinch") {
        const pts = Array.from(activeTouchPointersRef.current.values());
        const rect = stageRef.current?.getBoundingClientRect();
        if (pts.length < 2 || !rect) return;
        const currDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const currMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const currMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const nextZoom = clampCanvasZoom(
          interaction.startViewport.zoom * (currDist / Math.max(10, interaction.startDistance))
        );
        const zoomed = zoomViewportAroundPoint(
          interaction.startViewport,
          nextZoom,
          interaction.startMidX,
          interaction.startMidY
        );
        mutateActiveBoard(
          (board) => ({
            ...board,
            viewport: {
              zoom: zoomed.zoom,
              x: Math.round(zoomed.x + (currMidX - interaction.startMidX)),
              y: Math.round(zoomed.y + (currMidY - interaction.startMidY)),
            },
          }),
          { persist: "memory" }
        );
        return;
      }

      if (interaction.kind === "pan") {
        const dx = e.clientX - interaction.startClientX;
        const dy = e.clientY - interaction.startClientY;
        mutateActiveBoard(
          (board) => ({
            ...board,
            viewport: {
              ...board.viewport,
              x: Math.round(interaction.startViewport.x + dx),
              y: Math.round(interaction.startViewport.y + dy),
            },
          }),
          { persist: "memory" }
        );
        return;
      }

      if (interaction.kind === "node") {
        const zoom = activeBoardRef.current.viewport.zoom || 1;
        const totalDx = (e.clientX - interaction.startClientX) / zoom;
        const totalDy = (e.clientY - interaction.startClientY) / zoom;
        const stepDx = e.clientX - interaction.lastClientX;
        const stepDy = e.clientY - interaction.lastClientY;
        interaction.lastClientX = e.clientX;
        interaction.lastClientY = e.clientY;

        if (!interaction.moved && (Math.abs(totalDx) > 2 || Math.abs(totalDy) > 2)) {
          interaction.moved = true;
          setDraggingNodeId(interaction.nodeId);
          setDraggingZoneChildCount(interaction.attachedChildren.length);
        }

        if (interaction.moved) {
          setDragTilt({
            rx: clampTilt(-stepDy * 0.45),
            ry: clampTilt(stepDx * 0.45),
          });
          let nextX = Math.round(interaction.startX + totalDx);
          let nextY = Math.round(interaction.startY + totalDy);
          const draggedNode = activeBoardRef.current.nodes.find((n) => n.id === interaction.nodeId);

          // Magnetic Alignment Guides (non-zone cards, tahan Alt untuk drag bebas tanpa snap)
          if (draggedNode && draggedNode.type !== "zone" && !e.altKey) {
            const snap = computeAlignmentSnap(
              draggedNode,
              nextX,
              nextY,
              activeBoardRef.current.nodes,
              8
            );
            nextX = snap.x;
            nextY = snap.y;
            setAlignmentGuides(snap.guides);
          } else {
            setAlignmentGuides([]);
          }

          const appliedDx = nextX - interaction.startX;
          const appliedDy = nextY - interaction.startY;
          const childOffsets =
            interaction.attachedChildren.length > 0
              ? new Map(
                  interaction.attachedChildren.map((child) => [
                    child.id,
                    {
                      x: Math.round(child.startX + appliedDx),
                      y: Math.round(child.startY + appliedDy),
                    },
                  ])
                )
              : null;
          mutateActiveBoard(
            (board) => ({
              ...board,
              nodes: board.nodes.map((n) => {
                if (n.id === interaction.nodeId) {
                  return { ...n, x: nextX, y: nextY };
                }
                const movedChild = childOffsets?.get(n.id);
                if (movedChild) {
                  return { ...n, x: movedChild.x, y: movedChild.y };
                }
                return n;
              }),
            }),
            { persist: "memory" }
          );
        }
        return;
      }

      if (interaction.kind === "resize-zone") {
        const zoom = activeBoardRef.current.viewport.zoom || 1;
        const dx = (e.clientX - interaction.startClientX) / zoom;
        const dy = (e.clientY - interaction.startClientY) / zoom;
        if (!interaction.moved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
          interaction.moved = true;
        }
        const nextW = Math.max(280, Math.min(1800, Math.round(interaction.startWidth + dx)));
        const nextH = Math.max(200, Math.min(1400, Math.round(interaction.startHeight + dy)));
        mutateActiveBoard(
          (board) => ({
            ...board,
            nodes: board.nodes.map((n) =>
              n.id === interaction.nodeId && n.type === "zone"
                ? { ...n, width: nextW, height: nextH }
                : n
            ),
          }),
          { persist: "memory" }
        );
        return;
      }

      if (interaction.kind === "connect-drag") {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect) return;
        const dist = Math.hypot(
          e.clientX - interaction.startClientX,
          e.clientY - interaction.startClientY
        );
        if (dist > 6) {
          interaction.moved = true;
        }
        if (interaction.moved) {
          const worldPt = screenToCanvas(
            e.clientX - rect.left,
            e.clientY - rect.top,
            activeBoardRef.current.viewport
          );
          setLiveWire({
            fromNodeId: interaction.fromNodeId,
            toX: worldPt.x,
            toY: worldPt.y,
          });
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        activeTouchPointersRef.current.delete(e.pointerId);
      }
      const interaction = interactionRef.current;
      if (!interaction) return;
      if (interaction.kind === "pinch" && activeTouchPointersRef.current.size >= 2) {
        return;
      }
      interactionRef.current = null;

      if (interaction.kind === "pan" || interaction.kind === "pinch") {
        flushDirtyWorkspace();
        return;
      }

      if (interaction.kind === "node") {
        setDraggingNodeId(null);
        setDraggingZoneChildCount(0);
        setDragTilt({ rx: 0, ry: 0 });
        setAlignmentGuides([]);
        if (interaction.moved) {
          const nextStack = [...undoStackRef.current.slice(-24), interaction.beforeSnapshot];
          undoStackRef.current = nextStack;
          setUndoStack(nextStack);
          redoStackRef.current = [];
          setRedoStack([]);
          mutateActiveBoard((board) => ({ ...board, updatedAt: new Date().toISOString() }), {
            persist: "immediate",
          });
        } else {
          flushDirtyWorkspace();
        }
        return;
      }

      if (interaction.kind === "resize-zone") {
        if (interaction.moved) {
          const nextStack = [...undoStackRef.current.slice(-24), interaction.beforeSnapshot];
          undoStackRef.current = nextStack;
          setUndoStack(nextStack);
          redoStackRef.current = [];
          setRedoStack([]);
          mutateActiveBoard((board) => ({ ...board, updatedAt: new Date().toISOString() }), {
            persist: "immediate",
          });
        } else {
          flushDirtyWorkspace();
        }
        return;
      }

      if (interaction.kind === "connect-drag") {
        if (interaction.moved) {
          const hitEl = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          const pinEl = hitEl?.closest("[data-pin-node-id]") as HTMLElement | null;
          const cardEl = hitEl?.closest("[data-node-id]") as HTMLElement | null;
          const targetId =
            pinEl?.getAttribute("data-pin-node-id") ||
            cardEl?.getAttribute("data-node-id");

          if (targetId && targetId !== interaction.fromNodeId) {
            createEdgeBetween(interaction.fromNodeId, targetId);
          }
          setConnectSourceNodeId(null);
        }
        setLiveWire(null);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [createEdgeBetween, flushDirtyWorkspace, mutateActiveBoard]);

  // Keyboard shortcuts (Ctrl+Z Undo, Escape, Delete selected node/edge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      const isTyping =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        (document.activeElement as HTMLElement | null)?.isContentEditable;

      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") || (e.key === "/" && !isTyping)) {
        e.preventDefault();
        setIsSearchOpen(true);
        setIsBoardMenuOpen(false);
        setIsLedgerOpen(false);
        return;
      }

      if (e.key.toLowerCase() === "l" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping) {
        e.preventDefault();
        setIsLedgerOpen((prev) => {
          const next = !prev;
          if (next) {
            setIsBoardMenuOpen(false);
            setIsShareFlyoutOpen(false);
            setIsSearchOpen(false);
            setInsertDrawer((d) => ({ ...d, open: false }));
          }
          return next;
        });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !isTyping) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !isTyping) {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === "Escape") {
        // ESC mundur tepat 1 level hierarki antarmuka
        if (readerNewsStory) {
          setReaderNewsStory(null);
          return;
        }
        if (isSearchOpen) {
          setIsSearchOpen(false);
          return;
        }
        if (insertDrawer.open) {
          setInsertDrawer((prev) => ({ ...prev, open: false }));
          return;
        }
        if (isBoardMenuOpen || isShareFlyoutOpen) {
          setIsBoardMenuOpen(false);
          setIsShareFlyoutOpen(false);
          return;
        }
        if (isLedgerOpen) {
          if (ledgerTickerFilter !== null) {
            setLedgerTickerFilter(null);
          } else {
            setIsLedgerOpen(false);
          }
          return;
        }
        if (connectSourceNodeId || liveWire) {
          setConnectSourceNodeId(null);
          setLiveWire(null);
          return;
        }
        if (selectedEdgeId || selectedNodeId) {
          setSelectedEdgeId(null);
          setSelectedNodeId(null);
          return;
        }
        if (evidenceFilter !== "all") {
          setEvidenceFilter("all");
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && !isTyping) {
        if (selectedEdgeId) {
          e.preventDefault();
          mutateActiveBoard(
            (b) => ({
              ...b,
              updatedAt: new Date().toISOString(),
              edges: b.edges.filter((edge) => edge.id !== selectedEdgeId),
            }),
            { recordUndo: true }
          );
          setSelectedEdgeId(null);
        } else if (selectedNodeId) {
          e.preventDefault();
          mutateActiveBoard(
            (b) => ({
              ...b,
              updatedAt: new Date().toISOString(),
              nodes: b.nodes.filter((n) => n.id !== selectedNodeId),
              edges: b.edges.filter(
                (edge) =>
                  edge.fromNodeId !== selectedNodeId &&
                  edge.toNodeId !== selectedNodeId
              ),
            }),
            { recordUndo: true }
          );
          setSelectedNodeId(null);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    connectSourceNodeId,
    evidenceFilter,
    handleRedo,
    handleUndo,
    insertDrawer.open,
    isBoardMenuOpen,
    isLedgerOpen,
    isSearchOpen,
    isShareFlyoutOpen,
    ledgerTickerFilter,
    liveWire,
    mutateActiveBoard,
    readerNewsStory,
    selectedEdgeId,
    selectedNodeId,
  ]);

  // Stage background pan & 2-finger pinch-to-zoom
  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "touch") {
        activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchPointersRef.current.size === 2) {
          const pts = Array.from(activeTouchPointersRef.current.values());
          const rect = stageRef.current?.getBoundingClientRect();
          if (rect) {
            setDraggingNodeId(null);
            setDragTilt({ rx: 0, ry: 0 });
            interactionRef.current = {
              kind: "pinch",
              startDistance: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
              startViewport: { ...activeBoardRef.current.viewport },
              startMidX: (pts[0].x + pts[1].x) / 2 - rect.left,
              startMidY: (pts[0].y + pts[1].y) / 2 - rect.top,
            };
          }
          return;
        }
      }

      if (e.button !== 0 && e.button !== 1) return;
      const target = e.target as HTMLElement;
      if (target.closest("[data-node-id]") || target.closest("[data-edge-ui='true']")) {
        return;
      }
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setIsBoardMenuOpen(false);

      if (connectSourceNodeId && toolMode === "select") {
        setConnectSourceNodeId(null);
      }

      interactionRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewport: { ...activeBoardRef.current.viewport },
      };
    },
    [connectSourceNodeId, toolMode]
  );

  // Node drag start
  const handleCardPointerDown = useCallback(
    (nodeId: string, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;

      // Jika sedang dalam mode Tali Merah atau ada source pin aktif, klik kartu target langsung menghubungkan tali
      if (connectSourceNodeId && connectSourceNodeId !== nodeId) {
        e.stopPropagation();
        createEdgeBetween(connectSourceNodeId, nodeId);
        setConnectSourceNodeId(null);
        return;
      }

      if (toolMode === "connect") {
        e.stopPropagation();
        setConnectSourceNodeId(nodeId);
        flashToast("Pilih kartu tujuan untuk menyambung tali merah");
        return;
      }

      const node = activeBoardRef.current.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);

      // Normalisasi zIndex 1..N saat memilih kartu non-zona agar zIndex tidak pernah membengkak
      if (node.type !== "zone") {
        const maxZ = activeBoardRef.current.nodes.reduce(
          (acc, n) => (n.type === "zone" ? acc : Math.max(acc, n.zIndex)),
          0
        );
        if (node.zIndex < maxZ || maxZ > activeBoardRef.current.nodes.length) {
          mutateActiveBoard(
            (b) => ({
              ...b,
              nodes: bringNodeToFrontNormalized(b.nodes, nodeId),
            }),
            { persist: "memory" }
          );
        }
      }

      const attachedChildren =
        node.type === "zone" && !e.altKey
          ? getNodesInsideZone(node, activeBoardRef.current.nodes)
              .map((childId) => activeBoardRef.current.nodes.find((n) => n.id === childId))
              .filter((n): n is CanvasNode => Boolean(n))
              .map((child) => ({ id: child.id, startX: child.x, startY: child.y }))
          : [];

      interactionRef.current = {
        kind: "node",
        nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        startX: node.x,
        startY: node.y,
        attachedChildren,
        moved: false,
        beforeSnapshot: workspaceRef.current,
      };
    },
    [connectSourceNodeId, createEdgeBetween, flashToast, mutateActiveBoard, toolMode]
  );

  // Push-pin drag-to-connect
  const handlePinPointerDown = useCallback(
    (nodeId: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      interactionRef.current = {
        kind: "connect-drag",
        fromNodeId: nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
    },
    []
  );

  // Push-pin click-to-connect
  const handlePinClick = useCallback(
    (nodeId: string, e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!connectSourceNodeId) {
        setConnectSourceNodeId(nodeId);
        flashToast("Pin aktif — klik pin atau kartu lain untuk tarik tali merah");
        return;
      }
      if (connectSourceNodeId === nodeId) {
        setConnectSourceNodeId(null);
        return;
      }
      createEdgeBetween(connectSourceNodeId, nodeId);
      setConnectSourceNodeId(null);
    },
    [connectSourceNodeId, createEdgeBetween, flashToast]
  );

  const handleResizeZonePointerDown = useCallback(
    (nodeId: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      const node = activeBoardRef.current.nodes.find((n) => n.id === nodeId);
      if (!node || node.type !== "zone") return;
      interactionRef.current = {
        kind: "resize-zone",
        nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWidth: node.width,
        startHeight: node.height,
        moved: false,
        beforeSnapshot: workspaceRef.current,
      };
    },
    []
  );

  const handleSelectNode = useCallback((id: string) => {
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  }, []);

  const handleUpdateNode = useCallback(
    (nodeId: string, patch: Partial<CanvasNode>) => {
      mutateActiveBoard(
        (board) => ({
          ...board,
          updatedAt: new Date().toISOString(),
          nodes: board.nodes.map((n) =>
            n.id === nodeId ? ({ ...n, ...patch } as CanvasNode) : n
          ),
        }),
        { persist: "debounced" }
      );
    },
    [mutateActiveBoard]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      mutateActiveBoard(
        (board) => ({
          ...board,
          updatedAt: new Date().toISOString(),
          nodes: board.nodes.filter((n) => n.id !== nodeId),
          edges: board.edges.filter(
            (e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId
          ),
        }),
        { recordUndo: true }
      );
      if (selectedNodeId === nodeId) setSelectedNodeId(null);
      if (connectSourceNodeId === nodeId) setConnectSourceNodeId(null);
      flashToast("Kartu dihapus dari papan", { canUndo: true });
    },
    [connectSourceNodeId, flashToast, mutateActiveBoard, selectedNodeId]
  );

  // Tambah kartu-kartu ke papan aktif
  const handleAddNoteNode = useCallback(() => {
    const board = activeBoardRef.current;
    if (board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) {
      flashToast(`Batas maksimal ${MAX_CANVAS_NODES_PER_BOARD} item per papan tercapai`);
      return;
    }
    const centerWorld = screenToCanvas(
      stageSize.width * 0.45,
      stageSize.height * 0.4,
      board.viewport
    );
    const pos = findNextPlacement(board.nodes, Math.round(centerWorld.x), Math.round(centerWorld.y));
    const maxZ = board.nodes.reduce(
      (acc, n) => (n.type === "zone" ? acc : Math.max(acc, n.zIndex)),
      10
    );
    const noteNode: CanvasNode = {
      id: generateCanvasId("note"),
      type: "note",
      x: pos.x,
      y: pos.y,
      width: 268,
      zIndex: maxZ + 1,
      title: "Tesis Investigasi",
      body: "Tulis hipotesis, katalis makro, atau risiko invalidasi di sini...",
      tone: "ivory",
    };
    mutateActiveBoard(
      (b) => ({
        ...b,
        updatedAt: new Date().toISOString(),
        nodes: [...b.nodes, noteNode],
      }),
      { recordUndo: true }
    );
    setSelectedNodeId(noteNode.id);
    setSelectedEdgeId(null);
  }, [flashToast, mutateActiveBoard, stageSize.height, stageSize.width]);

  const handleAddZoneNode = useCallback(() => {
    const board = activeBoardRef.current;
    if (board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) {
      flashToast(`Batas maksimal ${MAX_CANVAS_NODES_PER_BOARD} item per papan tercapai`);
      return;
    }
    const centerWorld = screenToCanvas(
      stageSize.width * 0.3,
      stageSize.height * 0.25,
      board.viewport
    );
    const zoneNode: CanvasNode = {
      id: generateCanvasId("zone"),
      type: "zone",
      x: Math.round(centerWorld.x),
      y: Math.round(centerWorld.y),
      width: 480,
      height: 320,
      zIndex: 1,
      title: "ZONA RISET BARU",
      tone: "teal",
    };
    mutateActiveBoard(
      (b) => ({
        ...b,
        updatedAt: new Date().toISOString(),
        nodes: [zoneNode, ...b.nodes],
      }),
      { recordUndo: true }
    );
    setSelectedNodeId(zoneNode.id);
  }, [flashToast, mutateActiveBoard, stageSize.height, stageSize.width]);

  const handleAddStockFromDrawer = useCallback(
    (stock: { ticker: string; name: string; sector: string }) => {
      let added = false;
      mutateActiveBoard(
        (board) => {
          const nextBoard = addStockNodeToBoard(board, stock);
          added = nextBoard.nodes.length > board.nodes.length;
          if (added) {
            const newest = nextBoard.nodes[nextBoard.nodes.length - 1];
            if (newest) setSelectedNodeId(newest.id);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(
        added
          ? `Chart ${stock.ticker} ditambahkan ke Canvas`
          : `${stock.ticker} sudah ada di papan ini`
      );
    },
    [flashToast, mutateActiveBoard]
  );

  const handleAddNewsFromDrawer = useCallback(
    (story: LiveMarketNewsItem) => {
      let added = false;
      mutateActiveBoard(
        (board) => {
          const nextBoard = addNewsNodeToBoard(board, story);
          added = nextBoard.nodes.length > board.nodes.length;
          if (added) {
            const newest = nextBoard.nodes[nextBoard.nodes.length - 1];
            if (newest) setSelectedNodeId(newest.id);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(
        added ? "Kliping berita disematkan ke Canvas" : "Berita ini sudah ada di papan"
      );
    },
    [flashToast, mutateActiveBoard]
  );

  const handleAddMacroFromDrawer = useCallback(
    (macro: { symbol: string; name?: string; note?: string }) => {
      let added = false;
      mutateActiveBoard(
        (board) => {
          const nextBoard = addMacroNodeToBoard(board, macro);
          added = nextBoard.nodes.length > board.nodes.length;
          if (added) {
            const newest = nextBoard.nodes[nextBoard.nodes.length - 1];
            if (newest) setSelectedNodeId(newest.id);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(
        added
          ? `Kartu Makro ${macro.symbol} ditambahkan ke Canvas`
          : `Makro ${macro.symbol} sudah ada di papan`
      );
    },
    [flashToast, mutateActiveBoard]
  );

  const handleAddVideoFromDrawer = useCallback(
    (video: NewsVideoItem) => {
      let added = false;
      mutateActiveBoard(
        (board) => {
          const nextBoard = addVideoNodeToBoard(board, video);
          added = nextBoard.nodes.length > board.nodes.length;
          if (added) {
            const newest = nextBoard.nodes[nextBoard.nodes.length - 1];
            if (newest) setSelectedNodeId(newest.id);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(
        added ? "Kliping video disematkan ke Canvas" : "Video ini sudah ada di papan"
      );
    },
    [flashToast, mutateActiveBoard]
  );

  const handleFocusNodeFromSearch = useCallback(
    (node: CanvasNode) => {
      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
      setIsSearchOpen(false);
      setBoardSearchQuery("");
      mutateActiveBoard((board) => ({
        ...board,
        nodes: bringNodeToFrontNormalized(board.nodes, node.id),
        viewport: computeFocusNodeViewport(
          node,
          stageSize.width,
          stageSize.height,
          board.viewport.zoom
        ),
      }));
    },
    [mutateActiveBoard, stageSize.height, stageSize.width]
  );

  const handleOpenNewsReaderFromCard = useCallback(
    (node: CanvasNewsNode) => {
      const liveMatch = liveNewsItems.find((item) => item.id === node.articleId);
      if (liveMatch) {
        setReaderNewsStory(liveMatch);
        return;
      }
      setReaderNewsStory({
        id: node.articleId,
        title: node.title,
        summary: node.summary,
        link: node.link,
        publisher: node.publisher,
        publishedAt: new Date().toISOString(),
        publishedWib: node.publishedWib,
        category: "CORPORATE",
        sentiment: node.sentiment,
        tickers: [...node.tickers],
        imageUrl: node.imageUrl,
      });
    },
    [liveNewsItems]
  );

  const handleExportSvg = useCallback(() => {
    try {
      downloadCanvasSvg(activeBoardRef.current, quotes, macroTickers);
      flashToast("File vektor .svg papan berhasil diekspor");
    } catch {
      flashToast("Gagal mengekspor SVG papan");
    }
  }, [flashToast, macroTickers, quotes]);

  const handleExportPng = useCallback(() => {
    void downloadCanvasPng(activeBoardRef.current, quotes, macroTickers, 2)
      .then((ok) => {
        flashToast(
          ok
            ? "Gambar papan resolusi tinggi (.png) berhasil diekspor"
            : "Gagal mengekspor PNG papan"
        );
      })
      .catch(() => {
        flashToast("Gagal mengekspor PNG papan");
      });
  }, [flashToast, macroTickers, quotes]);

  // Viewport actions
  const handleStepZoom = useCallback(
    (deltaMultiplier: number) => {
      mutateActiveBoard((board) => {
        const nextZoom = clampCanvasZoom(board.viewport.zoom * deltaMultiplier);
        return {
          ...board,
          viewport: zoomViewportAroundPoint(
            board.viewport,
            nextZoom,
            stageSize.width / 2,
            stageSize.height / 2
          ),
        };
      });
    },
    [mutateActiveBoard, stageSize.height, stageSize.width]
  );

  const handleFitAll = useCallback(() => {
    mutateActiveBoard((board) => ({
      ...board,
      viewport: computeFitViewport(board.nodes, stageSize.width, stageSize.height),
    }));
  }, [mutateActiveBoard, stageSize.height, stageSize.width]);

  const handleToggleTheme = useCallback(() => {
    mutateActiveBoard((board) => ({
      ...board,
      updatedAt: new Date().toISOString(),
      theme: board.theme === "obsidian" ? "warm" : "obsidian",
    }));
  }, [mutateActiveBoard]);

  // Multi-board actions
  const handleSelectBoard = useCallback(
    (boardId: string) => {
      commitWorkspace({
        ...workspaceRef.current,
        activeBoardId: boardId,
      });
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setConnectSourceNodeId(null);
      setIsBoardMenuOpen(false);
    },
    [commitWorkspace]
  );

  const handleCreateNewBoard = useCallback(() => {
    const current = workspaceRef.current;
    if (current.boards.length >= MAX_CANVAS_BOARDS) {
      flashToast(`Maksimal ${MAX_CANVAS_BOARDS} papan lokal tersimpan`);
      return;
    }
    const nextBoard = createEmptyBoard(
      `Investigasi #${current.boards.length + 1}`,
      activeBoardRef.current.theme
    );
    commitWorkspace(
      {
        ...current,
        activeBoardId: nextBoard.id,
        boards: [...current.boards, nextBoard],
      },
      { recordUndo: true }
    );
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setIsBoardMenuOpen(false);
    flashToast(`Papan "${nextBoard.title}" dibuat`);
  }, [commitWorkspace, flashToast]);

  const handleCreateBoardFromTemplate = useCallback(
    (templateId: CanvasBoardTemplateId) => {
      const current = workspaceRef.current;
      if (current.boards.length >= MAX_CANVAS_BOARDS) {
        flashToast(`Maksimal ${MAX_CANVAS_BOARDS} papan tersimpan`);
        return;
      }
      const nextBoard = createBoardFromTemplate(templateId, {
        theme: activeBoardRef.current.theme,
        liveNewsItems,
        quotes,
        macroTickers,
      });
      commitWorkspace(
        {
          ...current,
          activeBoardId: nextBoard.id,
          boards: [...current.boards, nextBoard],
        },
        { recordUndo: true }
      );
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setIsBoardMenuOpen(false);
      flashToast(`Template "${nextBoard.title}" dibuat`, { canUndo: true });
    },
    [commitWorkspace, flashToast, liveNewsItems, macroTickers, quotes]
  );

  const loadSharedSnapshots = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingSnapshots(true);
    try {
      const res = await fetch("/api/user/canvas/share", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { snapshots?: CanvasSharedSnapshotSummary[] };
      if (Array.isArray(data.snapshots)) {
        setSharedSnapshots(data.snapshots);
      }
    } catch {
      // Abaikan gangguan sementara saat memuat daftar tautan
    } finally {
      setIsLoadingSnapshots(false);
    }
  }, [isAuthenticated]);

  const handleToggleShareFlyout = useCallback(() => {
    setIsShareFlyoutOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsBoardMenuOpen(false);
        setInsertDrawer((d) => ({ ...d, open: false }));
        setIsSearchOpen(false);
        if (isAuthenticated) {
          void loadSharedSnapshots();
        }
      }
      return next;
    });
  }, [isAuthenticated, loadSharedSnapshots]);

  const handleCopySnapshotLink = useCallback(
    (snapshotId: string) => {
      const url = `${window.location.origin}/canvas/share/${snapshotId}`;
      void navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedSnapshotId(snapshotId);
      flashToast("Tautan snapshot read-only disalin");
      window.setTimeout(() => {
        setCopiedSnapshotId((cur) => (cur === snapshotId ? null : cur));
      }, 2200);
    },
    [flashToast]
  );

  const handlePublishSnapshot = useCallback(async () => {
    if (!isAuthenticated) return;
    const board = activeBoardRef.current;
    if (board.nodes.length === 0) {
      flashToast("Tambahkan minimal 1 kartu sebelum membagikan snapshot");
      return;
    }
    setIsPublishingSnapshot(true);
    try {
      const res = await fetch("/api/user/canvas/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ board }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        snapshot?: CanvasSharedSnapshotSummary;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.snapshot) {
        throw new Error(data.error || "Gagal menerbitkan snapshot Canvas.");
      }
      setSharedSnapshots((prev) => [data.snapshot!, ...prev]);
      handleCopySnapshotLink(data.snapshot.id);
    } catch (err: unknown) {
      flashToast(err instanceof Error ? err.message : "Gagal membagikan snapshot");
    } finally {
      setIsPublishingSnapshot(false);
    }
  }, [flashToast, handleCopySnapshotLink, isAuthenticated]);

  const handleRevokeSnapshot = useCallback(
    async (snapshotId: string) => {
      if (!isAuthenticated) return;
      setRevokingSnapshotId(snapshotId);
      try {
        const res = await fetch(
          `/api/user/canvas/share?id=${encodeURIComponent(snapshotId)}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "Gagal mencabut tautan snapshot.");
        }
        setSharedSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
        flashToast("Tautan snapshot dicabut");
      } catch (err: unknown) {
        flashToast(err instanceof Error ? err.message : "Gagal mencabut tautan snapshot");
      } finally {
        setRevokingSnapshotId(null);
      }
    },
    [flashToast, isAuthenticated]
  );

  const handleLoadStarterTemplate = useCallback(() => {
    const starter = createStarterInvestigationBoard(liveNewsItems, quotes);
    mutateActiveBoard(
      (b) => ({
        ...starter,
        id: b.id,
        theme: b.theme,
      }),
      { recordUndo: true }
    );
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setIsBoardMenuOpen(false);
    flashToast("Template investigasi awal dimuat", { canUndo: true });
  }, [flashToast, liveNewsItems, mutateActiveBoard, quotes]);

  const handleDeleteCurrentBoard = useCallback(() => {
    const current = workspaceRef.current;
    if (current.boards.length <= 1) {
      const fresh = createEmptyBoard("Papan Riset Baru", activeBoardRef.current.theme);
      commitWorkspace(
        {
          version: 1,
          activeBoardId: fresh.id,
          boards: [fresh],
        },
        { recordUndo: true }
      );
      setIsBoardMenuOpen(false);
      flashToast("Papan dikosongkan", { canUndo: true });
      return;
    }
    const remaining = current.boards.filter((b) => b.id !== activeBoardRef.current.id);
    commitWorkspace(
      {
        ...current,
        activeBoardId: remaining[0].id,
        boards: remaining,
      },
      { recordUndo: true }
    );
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setIsBoardMenuOpen(false);
    flashToast("Papan dihapus", { canUndo: true });
  }, [commitWorkspace, flashToast]);

  const handleCommitRenameBoard = useCallback(() => {
    const trimmed = boardTitleDraft.trim();
    setIsRenamingBoard(false);
    if (!trimmed) return;
    mutateActiveBoard((b) => ({
      ...b,
      title: trimmed.slice(0, 60),
      updatedAt: new Date().toISOString(),
    }));
  }, [boardTitleDraft, mutateActiveBoard]);

  // Export & Import JSON
  const handleExportJson = useCallback(() => {
    try {
      const payload = JSON.stringify(activeBoardRef.current, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName = activeBoardRef.current.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      a.href = url;
      a.download = `stocksense-canvas-${safeName || "board"}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flashToast("File .json papan berhasil diekspor");
    } catch {
      flashToast("Gagal mengekspor JSON papan");
    }
  }, [flashToast]);

  const handleImportJsonFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (file.size > 1_500_000) {
        flashToast("Ukuran file terlalu besar (maks. 1.5 MB)");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        const parsed = parseCanvasWorkspaceJson(text);
        if (!parsed || parsed.boards.length === 0) {
          flashToast("Format JSON Canvas tidak valid");
          return;
        }
        const importedBoard = parsed.boards[0];
        const current = workspaceRef.current;
        if (parsed.boards.length > 1) {
          commitWorkspace(parsed, { recordUndo: true });
          flashToast(`${parsed.boards.length} papan berhasil diimpor`);
        } else if (current.boards.length < MAX_CANVAS_BOARDS) {
          const freshBoard: CanvasBoard = {
            ...importedBoard,
            id: generateCanvasId("board"),
            updatedAt: new Date().toISOString(),
          };
          commitWorkspace(
            {
              ...current,
              activeBoardId: freshBoard.id,
              boards: [...current.boards, freshBoard],
            },
            { recordUndo: true }
          );
          flashToast(`Papan "${freshBoard.title}" ditambahkan`);
        } else {
          mutateActiveBoard(
            (b) => ({
              ...importedBoard,
              id: b.id,
              updatedAt: new Date().toISOString(),
            }),
            { recordUndo: true }
          );
          flashToast(`Papan aktif diganti dengan "${importedBoard.title}"`);
        }
      };
      reader.readAsText(file);
    },
    [commitWorkspace, flashToast, mutateActiveBoard]
  );

  // Fast lookups untuk rendering edges & drawer badges
  const nodeMap = useMemo(() => {
    const map = new Map<string, CanvasNode>();
    for (const node of activeBoard.nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [activeBoard.nodes]);

  const sortedNodes = useMemo(() => {
    return [...activeBoard.nodes].sort((a, b) => {
      if (a.type === "zone" && b.type !== "zone") return -1;
      if (a.type !== "zone" && b.type === "zone") return 1;
      return a.zIndex - b.zIndex;
    });
  }, [activeBoard.nodes]);

  const pinnedTickers = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) {
      if (n.type === "stock") set.add(n.ticker);
    }
    return set;
  }, [activeBoard.nodes]);

  const pinnedArticleIds = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) {
      if (n.type === "news") set.add(n.articleId);
    }
    return set;
  }, [activeBoard.nodes]);

  const pinnedMacroSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) {
      if (n.type === "macro") set.add(n.symbol.toUpperCase());
    }
    return set;
  }, [activeBoard.nodes]);

  const pinnedVideoIds = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) {
      if (n.type === "video") set.add(n.videoId);
    }
    return set;
  }, [activeBoard.nodes]);

  const boardSearchResults = useMemo(
    () => (isSearchOpen ? searchBoardNodes(activeBoard.nodes, boardSearchQuery) : []),
    [isSearchOpen, activeBoard.nodes, boardSearchQuery]
  );

  const ledgerSummary = useMemo(
    () => buildCanvasLedger(activeBoard),
    [activeBoard]
  );

  const offScreenClusters = useMemo(
    () =>
      computeOffScreenDirectionalClusters(
        activeBoard.nodes,
        activeBoard.viewport,
        stageSize.width,
        stageSize.height,
        evidenceFilter
      ),
    [
      activeBoard.nodes,
      activeBoard.viewport,
      stageSize.width,
      stageSize.height,
      evidenceFilter,
    ]
  );

  const handleFocusOffScreenCluster = useCallback(
    (cluster: OffScreenDirectionalCluster) => {
      const target = nodeMap.get(cluster.nearestNodeId);
      if (target) {
        handleFocusNodeFromSearch(target);
      }
    },
    [handleFocusNodeFromSearch, nodeMap]
  );

  const handleCycleNodeEvidenceFromLedger = useCallback(
    (nodeId: string, nextStatus: CanvasEvidenceStatus) => {
      mutateActiveBoard(
        (board) => ({
          ...board,
          updatedAt: new Date().toISOString(),
          nodes: board.nodes.map((n) =>
            n.id === nodeId
              ? ({
                  ...n,
                  evidenceStatus: nextStatus,
                  epistemic: createEpistemicMeta({
                    tier: toDefaultEvidenceTier(nextStatus),
                    asOf: new Date().toISOString(),
                    sourceLabel: n.epistemic?.sourceLabel || "The Ledger",
                    methodNote: `Status bukti diatur ke ${EVIDENCE_UI_META[nextStatus].label}`,
                  }),
                } as CanvasNode)
              : n
          ),
        }),
        { recordUndo: true }
      );
    },
    [mutateActiveBoard]
  );

  const watchlistSet = useMemo(() => new Set(customWatchlist), [customWatchlist]);

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId) return null;
    return activeBoard.edges.find((e) => e.id === selectedEdgeId) ?? null;
  }, [activeBoard.edges, selectedEdgeId]);

  const renderedEdges = useMemo(() => {
    return activeBoard.edges
      .map((edge) => {
        const fromNode = nodeMap.get(edge.fromNodeId);
        const toNode = nodeMap.get(edge.toNodeId);
        if (!fromNode || !toNode) return null;
        const fromPt = getNodePinAnchor(fromNode);
        const toPt = getNodePinAnchor(toNode);
        return {
          edge,
          fromPt,
          toPt,
          geom: computeCatenaryPath(fromPt, toPt),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [activeBoard.edges, nodeMap]);

  const liveWireGeometry = useMemo(() => {
    if (!liveWire) return null;
    const fromNode = nodeMap.get(liveWire.fromNodeId);
    if (!fromNode) return null;
    const fromPt = getNodePinAnchor(fromNode);
    return computeCatenaryPath(fromPt, { x: liveWire.toX, y: liveWire.toY });
  }, [liveWire, nodeMap]);

  // Minimap coordinate projection
  const minimapData = useMemo(() => {
    const mapW = 164;
    const mapH = 104;
    const nodes = activeBoard.nodes;
    let minX = 0;
    let minY = 0;
    let maxX = 1200;
    let maxY = 700;

    if (nodes.length > 0) {
      minX = Infinity;
      minY = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      for (const n of nodes) {
        const h = getEstimatedNodeHeight(n);
        minX = Math.min(minX, n.x - 100);
        minY = Math.min(minY, n.y - 100);
        maxX = Math.max(maxX, n.x + n.width + 100);
        maxY = Math.max(maxY, n.y + h + 100);
      }
    }

    const spanX = Math.max(600, maxX - minX);
    const spanY = Math.max(400, maxY - minY);
    const scale = Math.min((mapW - 12) / spanX, (mapH - 12) / spanY);
    const offsetX = (mapW - spanX * scale) / 2 - minX * scale;
    const offsetY = (mapH - spanY * scale) / 2 - minY * scale;

    const vp = activeBoard.viewport;
    const vpWorldLeft = -vp.x / vp.zoom;
    const vpWorldTop = -vp.y / vp.zoom;
    const vpWorldW = stageSize.width / vp.zoom;
    const vpWorldH = stageSize.height / vp.zoom;

    return {
      mapW,
      mapH,
      scale,
      offsetX,
      offsetY,
      viewportRect: {
        x: vpWorldLeft * scale + offsetX,
        y: vpWorldTop * scale + offsetY,
        w: vpWorldW * scale,
        h: vpWorldH * scale,
      },
    };
  }, [activeBoard.nodes, activeBoard.viewport, stageSize.height, stageSize.width]);

  const handleMinimapClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const targetWorldX = (clickX - minimapData.offsetX) / minimapData.scale;
      const targetWorldY = (clickY - minimapData.offsetY) / minimapData.scale;

      mutateActiveBoard((board) => ({
        ...board,
        viewport: {
          ...board.viewport,
          x: Math.round(stageSize.width / 2 - targetWorldX * board.viewport.zoom),
          y: Math.round(stageSize.height / 2 - targetWorldY * board.viewport.zoom),
        },
      }));
    },
    [
      minimapData.offsetX,
      minimapData.offsetY,
      minimapData.scale,
      mutateActiveBoard,
      stageSize.height,
      stageSize.width,
    ]
  );

  // Dot grid background bergerak sinkron dengan pan/zoom
  const gridStep = Math.max(12, Math.round(28 * activeBoard.viewport.zoom));
  const dotColor = isWarm ? "rgba(92,84,70,0.22)" : "rgba(148,163,184,0.16)";

  return (
    <section
      aria-label="StocksSense Investigation Canvas"
      className={`relative w-full h-[calc(100vh-56px)] min-h-[420px] flex flex-col overflow-hidden select-none transition-colors ${
        isWarm ? "bg-[#F2EFE7] text-[#1D1B18]" : "bg-[#090C12] text-slate-100"
      }`}
    >
      {/* Hidden JSON import input */}
      <input
        id="canvas-import-json-input"
        name="canvas-import-json"
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      {/* SPATIAL INFINITE CANVAS STAGE (Full-Height di bawah Navbar) */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        className={`relative flex-1 overflow-hidden touch-none ${
          toolMode === "connect" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
        }`}
        style={{
          backgroundImage: `radial-gradient(${dotColor} 1.2px, transparent 1.2px)`,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${activeBoard.viewport.x % gridStep}px ${
            activeBoard.viewport.y % gridStep
          }px`,
        }}
      >
        {/* FLOATING AUTO-EXPANDING LEFT RAIL + SIBLING UNCLIPPED BOARD FLYOUT */}
        <CanvasLeftRail
          isWarm={isWarm}
          isAuthenticated={isAuthenticated}
          syncStatus={syncStatus}
          boards={workspace.boards}
          activeBoard={activeBoard}
          isRailExpanded={isRailExpanded}
          isRailPinned={isRailPinned}
          railTransition={railTransition}
          flyoutTransition={flyoutTransition}
          isBoardMenuOpen={isBoardMenuOpen}
          isShareFlyoutOpen={isShareFlyoutOpen}
          isRenamingBoard={isRenamingBoard}
          boardTitleDraft={boardTitleDraft}
          toolMode={toolMode}
          insertDrawer={insertDrawer}
          isSearchOpen={isSearchOpen}
          isLedgerOpen={isLedgerOpen}
          evidenceFilter={evidenceFilter}
          evidenceCounts={ledgerSummary.countsByStatus}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          sharedSnapshots={sharedSnapshots}
          isLoadingSnapshots={isLoadingSnapshots}
          isPublishingSnapshot={isPublishingSnapshot}
          revokingSnapshotId={revokingSnapshotId}
          copiedSnapshotId={copiedSnapshotId}
          onRailMouseEnter={handleRailMouseEnter}
          onRailMouseLeave={handleRailMouseLeave}
          onRailFocusCapture={handleRailFocusCapture}
          onRailBlurCapture={handleRailBlurCapture}
          onToggleBoardMenu={() => {
            setIsBoardMenuOpen((prev) => {
              const next = !prev;
              if (next) {
                setIsShareFlyoutOpen(false);
                setInsertDrawer((d) => ({ ...d, open: false }));
                setIsSearchOpen(false);
              }
              return next;
            });
          }}
          onToggleShareFlyout={handleToggleShareFlyout}
          onPublishSnapshot={() => void handlePublishSnapshot()}
          onCopySnapshotLink={handleCopySnapshotLink}
          onRevokeSnapshot={(id) => void handleRevokeSnapshot(id)}
          onStartRenameBoard={() => {
            setIsBoardMenuOpen(false);
            setIsShareFlyoutOpen(false);
            setBoardTitleDraft(activeBoard.title);
            setIsRenamingBoard(true);
          }}
          onChangeBoardTitleDraft={setBoardTitleDraft}
          onCommitRenameBoard={handleCommitRenameBoard}
          onCancelRenameBoard={() => setIsRenamingBoard(false)}
          onTogglePinRail={() => {
            setIsRailPinned((prev) => {
              const next = !prev;
              if (!next) {
                setIsRailHovered(false);
                setIsRailFocused(false);
              }
              return next;
            });
          }}
          onSelectTool={(mode) => {
            setToolMode(mode);
            if (mode === "select") setConnectSourceNodeId(null);
            else setSelectedEdgeId(null);
          }}
          onToggleInsertDrawer={(tab) => {
            setIsBoardMenuOpen(false);
            setIsShareFlyoutOpen(false);
            setInsertDrawer((prev) => ({
              open: !(prev.open && prev.tab === tab),
              tab,
            }));
          }}
          onToggleSearch={() => {
            setIsBoardMenuOpen(false);
            setIsShareFlyoutOpen(false);
            setIsLedgerOpen(false);
            setIsSearchOpen((prev) => !prev);
            setBoardSearchQuery("");
          }}
          onToggleLedger={() => {
            setIsBoardMenuOpen(false);
            setIsShareFlyoutOpen(false);
            setIsSearchOpen(false);
            setInsertDrawer((d) => ({ ...d, open: false }));
            setIsLedgerOpen((prev) => !prev);
          }}
          onChangeEvidenceFilter={setEvidenceFilter}
          onAddNoteNode={handleAddNoteNode}
          onAddZoneNode={handleAddZoneNode}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onToggleTheme={handleToggleTheme}
          onExportPng={handleExportPng}
          onExportSvg={handleExportSvg}
          onExportJson={handleExportJson}
          onRequestImportJson={() => fileInputRef.current?.click()}
          onSelectBoard={handleSelectBoard}
          onCreateNewBoard={handleCreateNewBoard}
          onCreateBoardFromTemplate={handleCreateBoardFromTemplate}
          onLoadStarterTemplate={handleLoadStarterTemplate}
          onDeleteCurrentBoard={handleDeleteCurrentBoard}
        />
        {/* Subtle studio vignette */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isWarm
              ? "radial-gradient(circle at 18% 12%, rgba(30,123,133,0.06), transparent 46%), radial-gradient(circle at 85% 88%, rgba(180,83,9,0.06), transparent 44%)"
              : "radial-gradient(circle at 16% 12%, rgba(45,212,191,0.065), transparent 45%), radial-gradient(circle at 86% 85%, rgba(225,29,72,0.05), transparent 42%)",
          }}
        />

        {/* Transformed 2D World Stage */}
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{
            transform: `translate3d(${activeBoard.viewport.x}px, ${activeBoard.viewport.y}px, 0) scale(${activeBoard.viewport.zoom})`,
            willChange: "transform",
          }}
        >
          {/* 1. Stacking Layer Kartu & Zona (terisolasi di z-10 agar tidak pernah menelan layer tali) */}
          <div className="relative z-10">
            {sortedNodes.map((node) => (
              <CanvasNodeCard
                key={node.id}
                node={node}
                boardTheme={activeBoard.theme}
                provider={provider}
                quotes={quotes}
                macroTickers={macroTickers}
                isSelected={selectedNodeId === node.id}
                isDragging={draggingNodeId === node.id}
                isConnectSource={connectSourceNodeId === node.id}
                isConnectMode={toolMode === "connect" || Boolean(connectSourceNodeId)}
                isDimmed={
                  evidenceFilter !== "all" &&
                  node.type !== "zone" &&
                  inferNodeEvidenceStatus(node) !== evidenceFilter
                }
                dragTilt={draggingNodeId === node.id ? dragTilt : undefined}
                onSelect={handleSelectNode}
                onCardPointerDown={handleCardPointerDown}
                onPinPointerDown={handlePinPointerDown}
                onPinClick={handlePinClick}
                onResizeZonePointerDown={handleResizeZonePointerDown}
                onUpdateNode={handleUpdateNode}
                onDeleteNode={handleDeleteNode}
                onOpenTickerInTerminal={onOpenTickerInTerminal}
                onOpenNewsReader={handleOpenNewsReaderFromCard}
              />
            ))}
          </div>

          {/* 1B. Magnetic Alignment Guides saat drag kartu */}
          {alignmentGuides.length > 0 && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 z-30 overflow-visible"
              width={1}
              height={1}
            >
              {alignmentGuides.map((guide, idx) =>
                guide.orientation === "vertical" ? (
                  <line
                    key={`v-${idx}`}
                    x1={guide.position}
                    y1={guide.start}
                    x2={guide.position}
                    y2={guide.end}
                    stroke={isWarm ? "#0D7680" : "#2DD4BF"}
                    strokeWidth={1.25}
                    strokeDasharray="4 3"
                  />
                ) : (
                  <line
                    key={`h-${idx}`}
                    x1={guide.start}
                    y1={guide.position}
                    x2={guide.end}
                    y2={guide.position}
                    stroke={isWarm ? "#0D7680" : "#2DD4BF"}
                    strokeWidth={1.25}
                    strokeDasharray="4 3"
                  />
                )
              )}
            </svg>
          )}

          {/* 2. Stacking Layer Tali Catenary & Pill Label (selalu di z-20 di atas seluruh kartu) */}
          <CanvasEdgeLayer
            isWarm={isWarm}
            renderedEdges={renderedEdges}
            selectedEdgeId={selectedEdgeId}
            liveWireGeometry={liveWireGeometry}
            activeEvidenceFilter={evidenceFilter}
            onSelectEdge={(edgeId) => {
              setSelectedEdgeId(edgeId);
              setSelectedNodeId(null);
            }}
          />
        </div>

        {/* Empty State, Connect/Zone Banners, Off-Screen Directional Badges, Toast & Minimap/Zoom */}
        <CanvasOverlaysAndMinimap
          isWarm={isWarm}
          nodes={activeBoard.nodes}
          zoom={activeBoard.viewport.zoom}
          connectSourceNodeId={connectSourceNodeId}
          draggingZoneChildCount={draggingZoneChildCount}
          statusToast={statusToast}
          canUndo={undoStack.length > 0}
          flyoutTransition={flyoutTransition}
          minimapData={minimapData}
          offScreenClusters={offScreenClusters}
          isRailExpanded={isRailExpanded}
          evidenceFilter={evidenceFilter}
          hasSelectedEdge={Boolean(selectedEdge)}
          onResetEvidenceFilter={() => setEvidenceFilter("all")}
          onFocusOffScreenCluster={handleFocusOffScreenCluster}
          onLoadStarterTemplate={handleLoadStarterTemplate}
          onCreateBoardFromTemplate={handleCreateBoardFromTemplate}
          onOpenStockInsert={() => setInsertDrawer({ open: true, tab: "stock" })}
          onCancelConnect={() => setConnectSourceNodeId(null)}
          onUndo={handleUndo}
          onMinimapClick={handleMinimapClick}
          onStepZoom={handleStepZoom}
          onResetZoom={() =>
            mutateActiveBoard((b) => ({
              ...b,
              viewport: { ...b.viewport, zoom: 1 },
            }))
          }
          onFitAll={handleFitAll}
        />

        {/* Floating Edge Inspector saat sebuah tali diklik */}
        {selectedEdge && (
          <CanvasEdgeInspector
            isWarm={isWarm}
            edge={selectedEdge}
            onChangeLabel={(value) =>
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.map((edge) =>
                    edge.id === selectedEdge.id ? { ...edge, label: value } : edge
                  ),
                }),
                { persist: "debounced" }
              )
            }
            onChangeTone={(tone) =>
              mutateActiveBoard((b) => ({
                ...b,
                updatedAt: new Date().toISOString(),
                edges: b.edges.map((edge) =>
                  edge.id === selectedEdge.id ? { ...edge, tone } : edge
                ),
              }))
            }
            onChangeEvidenceStatus={(nextStatus) =>
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.map((edge) =>
                    edge.id === selectedEdge.id
                      ? {
                          ...edge,
                          evidenceStatus: nextStatus,
                          style: nextStatus === "target" ? "dashed" : "solid",
                          epistemic: createEpistemicMeta({
                            tier: toDefaultEvidenceTier(nextStatus),
                            asOf: new Date().toISOString(),
                            sourceLabel: edge.epistemic?.sourceLabel || "Relasi Kausal Canvas",
                            methodNote: `Status bukti tali diatur ke ${EVIDENCE_UI_META[nextStatus].label}`,
                          }),
                        }
                      : edge
                  ),
                }),
                { recordUndo: true }
              )
            }
            onToggleDirected={() =>
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.map((edge) =>
                    edge.id === selectedEdge.id
                      ? { ...edge, directed: edge.directed === false }
                      : edge
                  ),
                }),
                { recordUndo: true }
              )
            }
            onFlipDirection={() =>
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.map((edge) =>
                    edge.id === selectedEdge.id
                      ? {
                          ...edge,
                          fromNodeId: edge.toNodeId,
                          toNodeId: edge.fromNodeId,
                        }
                      : edge
                  ),
                }),
                { recordUndo: true }
              )
            }
            onToggleStyle={(nextStyle) =>
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.map((edge) =>
                    edge.id === selectedEdge.id ? { ...edge, style: nextStyle } : edge
                  ),
                }),
                { recordUndo: true }
              )
            }
            onDelete={() => {
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.filter((edge) => edge.id !== selectedEdge.id),
                }),
                { recordUndo: true }
              );
              setSelectedEdgeId(null);
              flashToast("Tali dihapus", { canUndo: true });
            }}
            onClose={() => setSelectedEdgeId(null)}
          />
        )}

        {/* Floating In-Board Search & Jump Palette (Ctrl+F / /) */}
        <AnimatePresence>
          {isSearchOpen && (
            <motion.div
              key="canvas-inboard-search"
              data-canvas-scrollable="true"
              onPointerDown={(e) => e.stopPropagation()}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              role="dialog"
              aria-label="Cari kartu di papan Canvas"
              className={`absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[min(420px,calc(100vw-88px))] rounded-[8px] border shadow-2xl overflow-hidden ${
                isWarm
                  ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
                  : "bg-[#111622] border-[#253349] text-slate-100"
              }`}
            >
              <div
                className={`px-3 py-2 border-b flex items-center gap-2 ${
                  isWarm ? "border-[#E6E0D2]" : "border-[#1E2A3C]"
                }`}
              >
                <Search className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                <input
                  id="canvas-inboard-search-input"
                  name="canvasInboardSearch"
                  type="text"
                  autoFocus
                  value={boardSearchQuery}
                  onChange={(e) => setBoardSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && boardSearchResults.length > 0) {
                      e.preventDefault();
                      handleFocusNodeFromSearch(boardSearchResults[0]);
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setIsSearchOpen(false);
                    }
                  }}
                  placeholder="Cari kode saham, berita, makro, atau catatan di papan ini..."
                  className="flex-1 bg-transparent text-xs focus:outline-none placeholder:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  aria-label="Tutup pencarian papan"
                  className="p-1 rounded hover:bg-current/10"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="max-h-[260px] overflow-y-auto terminal-scroll divide-y divide-current/10">
                {boardSearchResults.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs opacity-60">
                    Tidak ada kartu yang cocok di papan ini.
                  </div>
                ) : (
                  boardSearchResults.map((node) => {
                    const icon =
                      node.type === "stock" ? (
                        <TrendingUp className="w-3.5 h-3.5 text-[#1E7B85] shrink-0" />
                      ) : node.type === "news" ? (
                        <Newspaper className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      ) : node.type === "macro" ? (
                        <Activity className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                      ) : node.type === "video" ? (
                        <Video className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <StickyNote className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      );
                    const primary =
                      node.type === "stock"
                        ? `${node.ticker} · ${node.name}`
                        : node.type === "macro"
                        ? `${node.symbol} · ${node.name}`
                        : node.type === "news" || node.type === "video" || node.type === "note"
                        ? node.title
                        : "";
                    const secondary =
                      node.type === "stock"
                        ? node.sector
                        : node.type === "news"
                        ? `${node.publisher} · ${node.publishedWib}`
                        : node.type === "macro"
                        ? "Makro Pulse"
                        : node.type === "video"
                        ? node.channelName
                        : "Catatan Tesis";

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => handleFocusNodeFromSearch(node)}
                        className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition ${
                          isWarm ? "hover:bg-[#F3EFE4]" : "hover:bg-[#172133]"
                        }`}
                      >
                        {icon}
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{primary}</div>
                          <div className="text-[10px] opacity-60 truncate">{secondary}</div>
                        </div>
                        <span className="font-mono text-[9.5px] opacity-50 shrink-0">Fokus ↵</span>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Slide-Over Insert Drawer (+ Saham / + Berita / + Makro / + Video) */}
        <CanvasInsertDrawer
          key={`${insertDrawer.open ? "open" : "closed"}-${insertDrawer.tab}`}
          isOpen={insertDrawer.open}
          initialTab={insertDrawer.tab}
          boardTheme={activeBoard.theme}
          quotes={quotes}
          liveNewsItems={liveNewsItems}
          macroTickers={macroTickers}
          videoItems={videoDeskItems}
          pinnedTickers={pinnedTickers}
          pinnedArticleIds={pinnedArticleIds}
          pinnedMacroSymbols={pinnedMacroSymbols}
          pinnedVideoIds={pinnedVideoIds}
          onAddStock={handleAddStockFromDrawer}
          onAddNews={handleAddNewsFromDrawer}
          onAddMacro={handleAddMacroFromDrawer}
          onAddVideo={handleAddVideoFromDrawer}
          onClose={() => setInsertDrawer((prev) => ({ ...prev, open: false }))}
        />

        {/* Full-Board The Ledger Timeline & Cross-Ticker Overlay (ESC returns 1 level up) */}
        <CanvasLedgerOverlay
          isOpen={isLedgerOpen}
          isWarm={isWarm}
          boardTitle={activeBoard.title}
          ledger={ledgerSummary}
          quotes={quotes}
          macroTickers={macroTickers}
          activeStatusFilter={evidenceFilter}
          onChangeStatusFilter={setEvidenceFilter}
          activeTickerFilter={ledgerTickerFilter}
          onChangeTickerFilter={setLedgerTickerFilter}
          onFocusNodeOnCanvas={(node) => {
            setIsLedgerOpen(false);
            handleFocusNodeFromSearch(node);
          }}
          onCycleNodeEvidenceStatus={handleCycleNodeEvidenceFromLedger}
          onOpenTickerInTerminal={onOpenTickerInTerminal}
          onClose={() => setIsLedgerOpen(false)}
        />

        {/* In-App Editorial News Reader Drawer saat klik "Baca" pada kliping berita (Pure Manual, tanpa tombol AI) */}
        <NewsReaderDrawer
          story={readerNewsStory}
          storyIndex={0}
          totalStories={1}
          watchlistSet={watchlistSet}
          quotes={quotes}
          onClose={() => setReaderNewsStory(null)}
          onNavigateStory={() => {}}
          onSelectStockFromNews={(ticker) => {
            setReaderNewsStory(null);
            onOpenTickerInTerminal?.(ticker);
          }}
          isBookmarked={readerNewsStory ? bookmarkedIds.has(readerNewsStory.id) : false}
          onToggleBookmark={toggleBookmark}
        />
      </div>
    </section>
  );
};
