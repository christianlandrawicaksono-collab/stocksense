"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { AlertTriangle } from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { NewsReaderDrawer } from "@/components/news/NewsReaderDrawer";
import { createEpistemicMeta, toDefaultEvidenceTier } from "@/lib/epistemic";
import { getNewsVideoDesk, type MarketProvider, type MarketQuote } from "@/lib/market-data";
import type { NewsVideoItem } from "@/lib/news-video";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import {
  addMacroNodeToBoard,
  addNewsNodeToBoard,
  addStockNodeToBoard,
  addVideoNodeToBoard,
  bringNodeToFrontNormalized,
  buildCanvasLedger,
  clampCanvasZoom,
  computeCatenaryPath,
  computeFitViewport,
  computeFocusNodeViewport,
  computeOffScreenDirectionalClusters,
  createZoneWrappingNodes,
  cullCanvasViewport,
  findNextPlacement,
  generateCanvasId,
  getCollapsedEnclosingZoneByNodeId,
  getEstimatedNodeHeight,
  getNodePinAnchor,
  getNodesInsideZone,
  getZoneChildCounts,
  inferNodeEvidenceStatus,
  MAX_CANVAS_EDGES_PER_BOARD,
  MAX_CANVAS_NODES_PER_BOARD,
  screenToCanvas,
  searchBoardNodes,
  zoomViewportAroundPoint,
  type CanvasEdge,
  type CanvasEvidenceStatus,
  type CanvasNewsNode,
  type CanvasNode,
  type OffScreenDirectionalCluster,
} from "@/lib/research-canvas";
import { CanvasNodeCard } from "./CanvasNodeCard";
import { CanvasInsertDrawer, type CanvasInsertTab } from "./CanvasInsertDrawer";
import { CanvasLeftRail } from "./CanvasLeftRail";
import { CanvasEdgeLayer } from "./CanvasEdgeLayer";
import { CanvasEdgeInspector } from "./CanvasEdgeInspector";
import { CanvasLedgerOverlay } from "./CanvasLedgerOverlay";
import { CanvasOverlaysAndMinimap } from "./CanvasOverlaysAndMinimap";
import { CanvasSearchModal } from "./CanvasSearchModal";
import { useCanvasHistoryAndPersistence } from "./useCanvasHistoryAndPersistence";
import { useCanvasPointerInteractions } from "./useCanvasPointerInteractions";
import {
  EVIDENCE_UI_META,
  FLYOUT_SPRING,
  RAIL_SPRING,
  REDUCED_TRANSITION,
  type CanvasToastState,
  type CanvasToolMode,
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
    canvasConflict,
    saveCanvasWorkspace,
    resolveCanvasConflictWithCloud,
    forceSaveCanvasConflictLocal,
  } = useUserCloudData();

  const bookmarkedIds = useMemo(
    () => new Set(bookmarkedItems.map((b) => b.id)),
    [bookmarkedItems]
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = useReducedMotion() ?? false;

  const [toolMode, setToolMode] = useState<CanvasToolMode>("select");
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectSourceNodeId, setConnectSourceNodeId] = useState<string | null>(null);

  const [isRailHovered, setIsRailHovered] = useState(false);
  const [isRailFocused, setIsRailFocused] = useState(false);
  const [isRailPinned, setIsRailPinned] = useState(false);
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isBoardMenuOpen, setIsBoardMenuOpen] = useState(false);
  const [isShareFlyoutOpen, setIsShareFlyoutOpen] = useState(false);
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
  const [readerNewsStory, setReaderNewsStory] = useState<LiveMarketNewsItem | null>(null);
  const [videoDeskItems, setVideoDeskItems] = useState<NewsVideoItem[]>([]);
  const [statusToast, setStatusToast] = useState<CanvasToastState | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 700,
  });

  useEffect(() => {
    const controller = new AbortController();
    void getNewsVideoDesk(controller.signal).then((data) => {
      if (!controller.signal.aborted && data && Array.isArray(data.videos)) {
        setVideoDeskItems(data.videos);
      }
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    };
  }, []);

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

  const clearSelection = useCallback(() => {
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
    setConnectSourceNodeId(null);
  }, []);

  const closeMenus = useCallback(() => {
    setIsBoardMenuOpen(false);
    setIsShareFlyoutOpen(false);
  }, []);

  const {
    workspace,
    activeBoard,
    workspaceRef,
    activeBoardRef,
    undoStack,
    redoStack,
    sharedSnapshots,
    isLoadingSnapshots,
    isPublishingSnapshot,
    revokingSnapshotId,
    copiedSnapshotId,
    flushDirtyWorkspace,
    mutateActiveBoard,
    pushUndoSnapshot,
    handleUndo,
    handleRedo,
    handleResolveConflictCloud,
    handleForceOverwriteConflictLocal,
    handleExportSvg,
    handleExportPng,
    handleSelectBoard,
    handleCreateNewBoard,
    handleCreateBoardFromTemplate,
    loadSharedSnapshots,
    handleCopySnapshotLink,
    handlePublishSnapshot,
    handleRevokeSnapshot,
    handleLoadStarterTemplate,
    handleDeleteCurrentBoard,
    handleCommitRenameBoard,
    handleExportJson,
    handleImportJsonFile,
  } = useCanvasHistoryAndPersistence({
    storedWorkspace,
    saveCanvasWorkspace,
    resolveCanvasConflictWithCloud,
    forceSaveCanvasConflictLocal,
    requestedBoardId,
    isAuthenticated,
    isSessionPending,
    syncStatus,
    onActiveBoardChange,
    liveNewsItems,
    provider,
    quotes,
    macroTickers,
    flashToast,
    setStatusToast,
    clearSelection,
    closeMenus,
    boardTitleDraft,
    setIsRenamingBoard,
  });

  const isWarm = activeBoard.theme === "warm";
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
    if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
    hoverOpenTimerRef.current = setTimeout(() => {
      setIsRailHovered(true);
    }, 65);
  }, []);

  const handleRailMouseLeave = useCallback(() => {
    if (hoverOpenTimerRef.current) {
      clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setIsRailHovered(false);
    }, 175);
  }, []);

  const handleRailFocusCapture = useCallback(() => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setIsRailFocused(true);
  }, []);

  const handleRailBlurCapture = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && e.currentTarget.contains(nextFocused)) return;
    setIsRailFocused(false);
  }, []);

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
        setSelectedNodeIds([]);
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
      setSelectedNodeIds([]);
      flashToast("Tali merah terhubung — klik label untuk ubah tesis");
    },
    [activeBoardRef, flashToast, mutateActiveBoard]
  );

  const {
    draggingNodeId,
    draggingZoneChildCount,
    dragTilt,
    liveWire,
    setLiveWire,
    alignmentGuides,
    marqueeBox,
    handleStagePointerDown,
    handleCardPointerDown,
    consumePointerHandledForNode,
    handlePinPointerDown,
    handlePinClick,
    handleResizeZonePointerDown,
  } = useCanvasPointerInteractions({
    stageRef,
    workspaceRef,
    activeBoardRef,
    toolMode,
    selectedNodeIds,
    connectSourceNodeId,
    setConnectSourceNodeId,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setIsBoardMenuOpen,
    mutateActiveBoard,
    flushDirtyWorkspace,
    pushUndoSnapshot,
    createEdgeBetween,
    flashToast,
  });

  const selectedNodeIdSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const handleDeleteSelectedNodes = useCallback(() => {
    if (selectedNodeIds.length === 0) return;
    const delSet = new Set(selectedNodeIds);
    const deletedCount = delSet.size;
    mutateActiveBoard(
      (b) => ({
        ...b,
        updatedAt: new Date().toISOString(),
        nodes: b.nodes.filter((n) => !delSet.has(n.id)),
        edges: b.edges.filter(
          (edge) => !delSet.has(edge.fromNodeId) && !delSet.has(edge.toNodeId)
        ),
      }),
      { recordUndo: true }
    );
    setSelectedNodeIds([]);
    if (connectSourceNodeId && delSet.has(connectSourceNodeId)) {
      setConnectSourceNodeId(null);
    }
    flashToast(deletedCount > 1 ? `${deletedCount} kartu dihapus` : "Kartu dihapus dari papan", {
      canUndo: true,
    });
  }, [connectSourceNodeId, flashToast, mutateActiveBoard, selectedNodeIds]);

  const handleWrapSelectionInZone = useCallback(() => {
    if (selectedNodeIds.length < 2) return;
    let wrappedZoneId: string | null = null;
    mutateActiveBoard(
      (b) => {
        const res = createZoneWrappingNodes(b, selectedNodeIds);
        wrappedZoneId = res.zoneId;
        return res.board;
      },
      { recordUndo: true }
    );
    if (wrappedZoneId) {
      setSelectedNodeIds([wrappedZoneId]);
      flashToast("Kartu dibungkus ke dalam Zona Riset baru", { canUndo: true });
    } else {
      flashToast("Batas maksimal item tercapai atau tidak ada kartu valid");
    }
  }, [flashToast, mutateActiveBoard, selectedNodeIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      const isTyping =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        (document.activeElement as HTMLElement | null)?.isContentEditable;

      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") ||
        (e.key === "/" && !isTyping)
      ) {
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
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !isTyping) {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        if (readerNewsStory) {
          e.preventDefault();
          setReaderNewsStory(null);
          return;
        }
        if (isSearchOpen) {
          e.preventDefault();
          setIsSearchOpen(false);
          return;
        }
        if (insertDrawer.open) {
          e.preventDefault();
          setInsertDrawer((prev) => ({ ...prev, open: false }));
          return;
        }
        if (isBoardMenuOpen || isShareFlyoutOpen) {
          setIsBoardMenuOpen(false);
          setIsShareFlyoutOpen(false);
          return;
        }
        if (isLedgerOpen) {
          if (ledgerTickerFilter !== null) setLedgerTickerFilter(null);
          else setIsLedgerOpen(false);
          return;
        }
        if (connectSourceNodeId || liveWire) {
          setConnectSourceNodeId(null);
          setLiveWire(null);
          return;
        }
        if (selectedEdgeId || selectedNodeIds.length > 0) {
          setSelectedEdgeId(null);
          setSelectedNodeIds([]);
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
        } else if (selectedNodeIds.length > 0) {
          e.preventDefault();
          handleDeleteSelectedNodes();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    connectSourceNodeId,
    evidenceFilter,
    handleDeleteSelectedNodes,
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
    selectedNodeIds,
    setLiveWire,
  ]);

  const handleSelectNode = useCallback(
    (id: string, e?: React.MouseEvent<HTMLDivElement>) => {
      if (consumePointerHandledForNode(id)) return;
      setSelectedEdgeId(null);
      if (e?.shiftKey || toolMode === "marquee") {
        setSelectedNodeIds((prev) =>
          prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
      } else {
        setSelectedNodeIds([id]);
      }
    },
    [consumePointerHandledForNode, toolMode]
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, patch: Partial<CanvasNode>) => {
      const targetNode = activeBoardRef.current.nodes.find((n) => n.id === nodeId);
      if (
        targetNode?.type === "zone" &&
        "collapsed" in patch &&
        patch.collapsed === true
      ) {
        const hiddenIds = new Set(
          getNodesInsideZone(targetNode, activeBoardRef.current.nodes)
        );
        if (hiddenIds.size > 0) {
          setSelectedNodeIds((prev) => prev.filter((id) => !hiddenIds.has(id)));
        }
      }
      mutateActiveBoard(
        (board) => ({
          ...board,
          updatedAt: new Date().toISOString(),
          nodes: board.nodes.map((n) => (n.id === nodeId ? ({ ...n, ...patch } as CanvasNode) : n)),
        }),
        { persist: "debounced" }
      );
    },
    [activeBoardRef, mutateActiveBoard]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      mutateActiveBoard(
        (board) => ({
          ...board,
          updatedAt: new Date().toISOString(),
          nodes: board.nodes.filter((n) => n.id !== nodeId),
          edges: board.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId),
        }),
        { recordUndo: true }
      );
      setSelectedNodeIds((prev) => prev.filter((id) => id !== nodeId));
      if (connectSourceNodeId === nodeId) setConnectSourceNodeId(null);
      flashToast("Kartu dihapus dari papan", { canUndo: true });
    },
    [connectSourceNodeId, flashToast, mutateActiveBoard]
  );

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
    setSelectedNodeIds([noteNode.id]);
    setSelectedEdgeId(null);
  }, [activeBoardRef, flashToast, mutateActiveBoard, stageSize.height, stageSize.width]);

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
    setSelectedNodeIds([zoneNode.id]);
  }, [activeBoardRef, flashToast, mutateActiveBoard, stageSize.height, stageSize.width]);

  const handleAddStockFromDrawer = useCallback(
    (stock: { ticker: string; name: string; sector: string }) => {
      let added = false;
      mutateActiveBoard(
        (board) => {
          const nextBoard = addStockNodeToBoard(board, stock);
          added = nextBoard.nodes.length > board.nodes.length;
          if (added) {
            const newest = nextBoard.nodes[nextBoard.nodes.length - 1];
            if (newest) setSelectedNodeIds([newest.id]);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(
        added ? `Chart ${stock.ticker} ditambahkan ke Canvas` : `${stock.ticker} sudah ada di papan ini`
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
            if (newest) setSelectedNodeIds([newest.id]);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(added ? "Kliping berita disematkan ke Canvas" : "Berita ini sudah ada di papan");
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
            if (newest) setSelectedNodeIds([newest.id]);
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
            if (newest) setSelectedNodeIds([newest.id]);
          }
          return nextBoard;
        },
        { recordUndo: true }
      );
      flashToast(added ? "Kliping video disematkan ke Canvas" : "Video ini sudah ada di papan");
    },
    [flashToast, mutateActiveBoard]
  );

  const handleFocusNodeFromSearch = useCallback(
    (node: CanvasNode) => {
      setSelectedNodeIds([node.id]);
      setSelectedEdgeId(null);
      setIsSearchOpen(false);
      setBoardSearchQuery("");
      mutateActiveBoard((board) => {
        const enclosingZone = getCollapsedEnclosingZoneByNodeId(board.nodes).get(node.id);
        const nextNodes = enclosingZone
          ? board.nodes.map((n) =>
              n.id === enclosingZone.id && n.type === "zone"
                ? { ...n, collapsed: undefined }
                : n
            )
          : board.nodes;
        return {
          ...board,
          nodes: bringNodeToFrontNormalized(nextNodes, node.id),
          viewport: computeFocusNodeViewport(
            node,
            stageSize.width,
            stageSize.height,
            board.viewport.zoom
          ),
        };
      });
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

  const handleToggleShareFlyout = useCallback(() => {
    setIsShareFlyoutOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsBoardMenuOpen(false);
        setInsertDrawer((d) => ({ ...d, open: false }));
        setIsSearchOpen(false);
        if (isAuthenticated) void loadSharedSnapshots();
      }
      return next;
    });
  }, [isAuthenticated, loadSharedSnapshots]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, CanvasNode>();
    for (const node of activeBoard.nodes) map.set(node.id, node);
    return map;
  }, [activeBoard.nodes]);

  const sortedNodes = useMemo(() => {
    return [...activeBoard.nodes].sort((a, b) => {
      if (a.type === "zone" && b.type !== "zone") return -1;
      if (a.type !== "zone" && b.type === "zone") return 1;
      return a.zIndex - b.zIndex;
    });
  }, [activeBoard.nodes]);

  const collapsedEnclosingByNodeId = useMemo(
    () => getCollapsedEnclosingZoneByNodeId(activeBoard.nodes),
    [activeBoard.nodes]
  );

  const zoneChildCounts = useMemo(
    () => getZoneChildCounts(activeBoard.nodes),
    [activeBoard.nodes]
  );

  const visibleSortedNodes = useMemo(
    () => sortedNodes.filter((n) => !collapsedEnclosingByNodeId.has(n.id)),
    [sortedNodes, collapsedEnclosingByNodeId]
  );

  const pinnedTickers = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) if (n.type === "stock") set.add(n.ticker);
    return set;
  }, [activeBoard.nodes]);

  const pinnedArticleIds = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) if (n.type === "news") set.add(n.articleId);
    return set;
  }, [activeBoard.nodes]);

  const pinnedMacroSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) if (n.type === "macro") set.add(n.symbol.toUpperCase());
    return set;
  }, [activeBoard.nodes]);

  const pinnedVideoIds = useMemo(() => {
    const set = new Set<string>();
    for (const n of activeBoard.nodes) if (n.type === "video") set.add(n.videoId);
    return set;
  }, [activeBoard.nodes]);

  const boardSearchResults = useMemo(
    () => (isSearchOpen ? searchBoardNodes(activeBoard.nodes, boardSearchQuery) : []),
    [isSearchOpen, activeBoard.nodes, boardSearchQuery]
  );

  const ledgerSummary = useMemo(() => buildCanvasLedger(activeBoard), [activeBoard]);

  const offScreenClusters = useMemo(
    () =>
      computeOffScreenDirectionalClusters(
        visibleSortedNodes,
        activeBoard.viewport,
        stageSize.width,
        stageSize.height,
        evidenceFilter
      ),
    [visibleSortedNodes, activeBoard.viewport, stageSize.width, stageSize.height, evidenceFilter]
  );

  const handleFocusOffScreenCluster = useCallback(
    (cluster: OffScreenDirectionalCluster) => {
      const target = nodeMap.get(cluster.nearestNodeId);
      if (target) handleFocusNodeFromSearch(target);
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

  const pinnedEdgeIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedEdgeId) set.add(selectedEdgeId);
    return set;
  }, [selectedEdgeId]);

  const liveWireFromNodeId = liveWire?.fromNodeId ?? null;

  const pinnedNodeIdsForCull = useMemo(() => {
    const set = new Set<string>(selectedNodeIds);
    if (connectSourceNodeId) set.add(connectSourceNodeId);
    if (liveWireFromNodeId) set.add(liveWireFromNodeId);
    if (draggingNodeId) {
      set.add(draggingNodeId);
      const dragged = nodeMap.get(draggingNodeId);
      if (dragged?.type === "zone") {
        for (const childId of getNodesInsideZone(dragged, activeBoard.nodes)) {
          set.add(childId);
        }
      }
    }
    return set;
  }, [
    selectedNodeIds,
    connectSourceNodeId,
    liveWireFromNodeId,
    draggingNodeId,
    nodeMap,
    activeBoard.nodes,
  ]);

  const effectiveEdgesForRender = useMemo(() => {
    const rawById = new Map<string, CanvasEdge>();
    const projectedEdges: CanvasEdge[] = [];
    for (const edge of activeBoard.edges) {
      const fromZone = collapsedEnclosingByNodeId.get(edge.fromNodeId);
      const toZone = collapsedEnclosingByNodeId.get(edge.toNodeId);
      if (fromZone && toZone && fromZone.id === toZone.id) {
        continue;
      }
      rawById.set(edge.id, edge);
      projectedEdges.push({
        ...edge,
        fromNodeId: fromZone?.id ?? edge.fromNodeId,
        toNodeId: toZone?.id ?? edge.toNodeId,
      });
    }
    return { rawById, projectedEdges };
  }, [activeBoard.edges, collapsedEnclosingByNodeId]);

  const culledViewport = useMemo(
    () =>
      cullCanvasViewport({
        nodes: visibleSortedNodes,
        edges: effectiveEdgesForRender.projectedEdges,
        viewport: activeBoard.viewport,
        stageWidth: stageSize.width,
        stageHeight: stageSize.height,
        overscanScreenPx: 280,
        pinnedNodeIds: pinnedNodeIdsForCull,
        pinnedEdgeIds,
      }),
    [
      visibleSortedNodes,
      effectiveEdgesForRender.projectedEdges,
      activeBoard.viewport,
      stageSize.width,
      stageSize.height,
      pinnedNodeIdsForCull,
      pinnedEdgeIds,
    ]
  );

  const renderedEdges = useMemo(() => {
    return culledViewport.visibleEdges
      .map((projectedEdge) => {
        const rawEdge = effectiveEdgesForRender.rawById.get(projectedEdge.id);
        if (!rawEdge) return null;
        const fromNode = nodeMap.get(projectedEdge.fromNodeId);
        const toNode = nodeMap.get(projectedEdge.toNodeId);
        if (!fromNode || !toNode) return null;
        const fromPt = getNodePinAnchor(fromNode);
        const toPt = getNodePinAnchor(toNode);
        return {
          edge: rawEdge,
          fromPt,
          toPt,
          geom: computeCatenaryPath(fromPt, toPt),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [culledViewport.visibleEdges, effectiveEdgesForRender.rawById, nodeMap]);

  const liveWireGeometry = useMemo(() => {
    if (!liveWire) return null;
    const fromNode = nodeMap.get(liveWire.fromNodeId);
    if (!fromNode) return null;
    const fromPt = getNodePinAnchor(fromNode);
    return computeCatenaryPath(fromPt, { x: liveWire.toX, y: liveWire.toY });
  }, [liveWire, nodeMap]);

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

  const gridStep = Math.max(12, Math.round(28 * activeBoard.viewport.zoom));
  const dotColor = isWarm ? "rgba(92,84,70,0.22)" : "rgba(148,163,184,0.16)";

  return (
    <section
      aria-label="StocksSense Investigation Canvas"
      className={`relative w-full h-[calc(100dvh-56px)] min-h-[420px] flex flex-col overflow-hidden select-none transition-colors ${
        isWarm ? "bg-[#F2EFE7] text-[#1D1B18]" : "bg-[#090C12] text-slate-100"
      }`}
    >
      <input
        id="canvas-import-json-input"
        name="canvas-import-json"
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      <div
        ref={stageRef}
        data-testid="canvas-stage"
        onPointerDown={handleStagePointerDown}
        className={`relative flex-1 overflow-hidden touch-none ${
          toolMode === "connect" || toolMode === "marquee"
            ? "cursor-crosshair"
            : "cursor-grab active:cursor-grabbing"
        }`}
        style={{
          backgroundImage: `radial-gradient(${dotColor} 1.2px, transparent 1.2px)`,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${activeBoard.viewport.x % gridStep}px ${
            activeBoard.viewport.y % gridStep
          }px`,
        }}
      >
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
            if (mode !== "connect") setConnectSourceNodeId(null);
            if (mode === "connect") setSelectedEdgeId(null);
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
          {/* 1. Stacking Layer Kartu & Zona (terisolasi di z-10 + viewport culling) */}
          <div className="relative z-10">
            {culledViewport.visibleNodes.map((node) => (
              <CanvasNodeCard
                key={node.id}
                node={node}
                boardTheme={activeBoard.theme}
                provider={provider}
                quotes={quotes}
                macroTickers={macroTickers}
                collapsedChildCount={
                  node.type === "zone" ? (zoneChildCounts.get(node.id) ?? 0) : undefined
                }
                isSelected={selectedNodeIdSet.has(node.id)}
                isDragging={draggingNodeId === node.id || (Boolean(draggingNodeId) && selectedNodeIdSet.has(node.id))}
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

          {/* 2. Stacking Layer Tali Catenary & Pill Label */}
          <CanvasEdgeLayer
            isWarm={isWarm}
            renderedEdges={renderedEdges}
            selectedEdgeId={selectedEdgeId}
            liveWireGeometry={liveWireGeometry}
            activeEvidenceFilter={evidenceFilter}
            onSelectEdge={(edgeId) => {
              setSelectedEdgeId(edgeId);
              setSelectedNodeIds([]);
            }}
          />

          {/* 3. Marquee Multi-Select Bounding Box */}
          {marqueeBox && (
            <div
              data-testid="canvas-marquee-box"
              aria-hidden="true"
              style={{
                left: marqueeBox.minX,
                top: marqueeBox.minY,
                width: Math.max(1, marqueeBox.maxX - marqueeBox.minX),
                height: Math.max(1, marqueeBox.maxY - marqueeBox.minY),
              }}
              className={`pointer-events-none absolute z-30 rounded-[3px] border-[1.5px] border-dashed ${
                isWarm
                  ? "border-[#1E7B85] bg-[#1E7B85]/12"
                  : "border-[#2DD4BF] bg-[#2DD4BF]/12"
              }`}
            />
          )}
        </div>

        {/* Conflict Resolution Banner (Optimistic Lock HTTP 409) */}
        {canvasConflict && (
          <div
            role="alert"
            className={`absolute top-3 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,540px)] rounded-lg border px-3.5 py-2.5 shadow-xl backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
              isWarm
                ? "bg-[#FFFBEB]/95 border-amber-600/45 text-[#451A03]"
                : "bg-[#1B140C]/95 border-amber-500/45 text-amber-100"
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold leading-snug">Konflik Sinkronisasi Cloud</p>
                <p className="text-[11px] opacity-85 leading-snug">
                  Papan ini diubah di tab atau perangkat lain. Pilih versi yang ingin dipertahankan.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 justify-end">
              <button
                type="button"
                onClick={handleResolveConflictCloud}
                className={`px-2.5 py-1.5 rounded border font-semibold transition ${
                  isWarm
                    ? "bg-white hover:bg-amber-50 border-amber-700/35 text-[#451A03]"
                    : "bg-[#111622] hover:bg-[#192133] border-amber-500/35 text-amber-100"
                }`}
              >
                Muat Versi Cloud
              </button>
              <button
                type="button"
                onClick={handleForceOverwriteConflictLocal}
                className="px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold transition"
              >
                Timpa dengan Lokal
              </button>
            </div>
          </div>
        )}

        <CanvasOverlaysAndMinimap
          isWarm={isWarm}
          nodes={activeBoard.nodes}
          zoom={activeBoard.viewport.zoom}
          connectSourceNodeId={connectSourceNodeId}
          draggingZoneChildCount={draggingZoneChildCount}
          statusToast={statusToast}
          canUndo={undoStack.length > 0}
          flyoutTransition={flyoutTransition}
          offScreenClusters={offScreenClusters}
          onFocusOffScreenCluster={handleFocusOffScreenCluster}
          minimapData={minimapData}
          isRailExpanded={isRailExpanded}
          evidenceFilter={evidenceFilter}
          hasSelectedEdge={Boolean(selectedEdge)}
          selectedCount={selectedNodeIds.length}
          onWrapSelectionInZone={handleWrapSelectionInZone}
          onDeleteSelection={handleDeleteSelectedNodes}
          onClearSelection={() => setSelectedNodeIds([])}
          onResetEvidenceFilter={() => setEvidenceFilter("all")}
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
            onChangeRelation={(relation) =>
              mutateActiveBoard(
                (b) => ({
                  ...b,
                  updatedAt: new Date().toISOString(),
                  edges: b.edges.map((edge) =>
                    edge.id === selectedEdge.id ? { ...edge, relation } : edge
                  ),
                }),
                { recordUndo: true }
              )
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

        <CanvasSearchModal
          isOpen={isSearchOpen}
          isWarm={isWarm}
          shouldReduceMotion={shouldReduceMotion}
          query={boardSearchQuery}
          results={boardSearchResults}
          onChangeQuery={setBoardSearchQuery}
          onFocusNode={handleFocusNodeFromSearch}
          onClose={() => setIsSearchOpen(false)}
        />

        <CanvasInsertDrawer
          key={`${insertDrawer.open ? "open" : "closed"}-${insertDrawer.tab}`}
          isOpen={insertDrawer.open}
          initialTab={insertDrawer.tab}
          boardTheme={activeBoard.theme}
          provider={provider}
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
          onOpenCanvasBoard={(boardId) => {
            setReaderNewsStory(null);
            handleSelectBoard(boardId);
          }}
          isBookmarked={readerNewsStory ? bookmarkedIds.has(readerNewsStory.id) : false}
          onToggleBookmark={toggleBookmark}
        />
      </div>
    </section>
  );
};
