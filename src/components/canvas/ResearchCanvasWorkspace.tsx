"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronRight,
  Cloud,
  Download,
  FilePlus2,
  FolderKanban,
  GitBranch,
  Maximize2,
  Minus,
  Moon,
  MousePointer2,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  RotateCcw,
  SquareDashed,
  StickyNote,
  Sun,
  Trash2,
  TrendingUp,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { LiveMarketNewsItem } from "@/types/market";
import {
  addNewsNodeToBoard,
  addStockNodeToBoard,
  bringNodeToFrontNormalized,
  clampCanvasZoom,
  computeCatenaryPath,
  computeFitViewport,
  createEmptyBoard,
  createStarterInvestigationBoard,
  findNextPlacement,
  generateCanvasId,
  getNodePinAnchor,
  getNodesInsideZone,
  MAX_CANVAS_BOARDS,
  MAX_CANVAS_EDGES_PER_BOARD,
  MAX_CANVAS_NODES_PER_BOARD,
  parseCanvasWorkspaceJson,
  screenToCanvas,
  zoomViewportAroundPoint,
  type CanvasBoard,
  type CanvasEdge,
  type CanvasEdgeStyle,
  type CanvasEdgeTone,
  type CanvasNode,
  type CanvasViewport,
  type CanvasWorkspaceState,
} from "@/lib/research-canvas";
import { CanvasNodeCard } from "./CanvasNodeCard";
import { CanvasInsertDrawer } from "./CanvasInsertDrawer";

interface ResearchCanvasWorkspaceProps {
  provider: MarketProvider;
  quotes: Record<string, MarketQuote>;
  liveNewsItems: LiveMarketNewsItem[];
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

const EDGE_TONE_META: Record<
  CanvasEdgeTone,
  { stroke: string; glow: string; label: string; badgeDark: string; badgeWarm: string }
> = {
  red: {
    stroke: "#E11D48",
    glow: "rgba(225,29,72,0.45)",
    label: "Kausal",
    badgeDark: "bg-[#2A0E16]/95 border-[#E11D48]/55 text-[#FDA4AF]",
    badgeWarm: "bg-[#FFF1F2]/95 border-[#E11D48]/50 text-[#9F1239]",
  },
  teal: {
    stroke: "#14B8A6",
    glow: "rgba(20,184,166,0.4)",
    label: "Konfirmasi",
    badgeDark: "bg-[#0B2528]/95 border-[#14B8A6]/55 text-[#5EEAD4]",
    badgeWarm: "bg-[#F0FDFA]/95 border-[#0D9488]/50 text-[#115E59]",
  },
  amber: {
    stroke: "#F59E0B",
    glow: "rgba(245,158,11,0.4)",
    label: "Risiko",
    badgeDark: "bg-[#281E0B]/95 border-[#F59E0B]/55 text-[#FCD34D]",
    badgeWarm: "bg-[#FFFBEB]/95 border-[#D97706]/50 text-[#92400E]",
  },
};

const RAIL_SPRING = {
  type: "spring" as const,
  stiffness: 400,
  damping: 32,
  mass: 0.75,
};

const FLYOUT_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 30,
  mass: 0.7,
};

const REDUCED_TRANSITION = { duration: 0.08 };

const FLYOUT_VARIANTS = {
  hidden: { opacity: 0, x: -10, scale: 0.97 },
  visible: { opacity: 1, x: 0, scale: 1 },
  exit: { opacity: 0, x: -8, scale: 0.97 },
};

const LABEL_VARIANTS = {
  hidden: { opacity: 0, x: -6 },
  visible: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -4 },
};

const TOAST_VARIANTS = {
  hidden: { opacity: 0, y: -8, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.98 },
};

const RAIL_FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7B85] focus-visible:ring-offset-1";

interface CanvasToastState {
  message: string;
  canUndo?: boolean;
}

function clampTilt(val: number): number {
  return Math.max(-4, Math.min(4, val));
}

export const ResearchCanvasWorkspace: React.FC<ResearchCanvasWorkspaceProps> = ({
  provider,
  quotes,
  liveNewsItems,
  onOpenTickerInTerminal,
}) => {
  const {
    isAuthenticated,
    syncStatus,
    canvasWorkspace: storedWorkspace,
    saveCanvasWorkspace,
  } = useUserCloudData();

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

  const activeBoard = useMemo<CanvasBoard>(() => {
    return (
      workspace.boards.find((b) => b.id === workspace.activeBoardId) ??
      workspace.boards[0]
    );
  }, [workspace]);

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
  const [isRenamingBoard, setIsRenamingBoard] = useState(false);
  const [boardTitleDraft, setBoardTitleDraft] = useState("");
  const [insertDrawer, setInsertDrawer] = useState<{
    open: boolean;
    tab: "stock" | "news";
  }>({ open: false, tab: "stock" });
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
    ? (isRailPinned || isRenamingBoard) && !isBoardMenuOpen
    : isRailPinned || isRailHovered || isRailFocused || isBoardMenuOpen || isRenamingBoard;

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
          const nextX = Math.round(interaction.startX + totalDx);
          const nextY = Math.round(interaction.startY + totalDy);
          const childOffsets =
            interaction.attachedChildren.length > 0
              ? new Map(
                  interaction.attachedChildren.map((child) => [
                    child.id,
                    {
                      x: Math.round(child.startX + totalDx),
                      y: Math.round(child.startY + totalDy),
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
        setConnectSourceNodeId(null);
        setLiveWire(null);
        setSelectedEdgeId(null);
        setSelectedNodeId(null);
        setIsBoardMenuOpen(false);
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
  }, [handleRedo, handleUndo, mutateActiveBoard, selectedEdgeId, selectedNodeId]);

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
        const h = n.type === "zone" ? n.height : n.type === "stock" ? 230 : 200;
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
        <div
          className="absolute left-3 top-3 z-40 flex items-start gap-2.5 pointer-events-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <motion.aside
            layout
            layoutDependency={isRailExpanded}
            transition={railTransition}
            aria-label="Alat Canvas Investigasi"
            data-canvas-scrollable="true"
            onMouseEnter={handleRailMouseEnter}
            onMouseLeave={handleRailMouseLeave}
            onFocusCapture={handleRailFocusCapture}
            onBlurCapture={handleRailBlurCapture}
            className={`pointer-events-auto rounded-[10px] border backdrop-blur-md flex flex-col py-2 px-1.5 select-none overflow-hidden ${
              isRailExpanded ? "w-[216px]" : "w-[52px]"
            } ${
              isWarm
                ? "bg-[#FCFBF7]/94 border-[#D8D1C2] text-[#1D1B18] shadow-[0_12px_32px_rgba(24,22,18,0.12)]"
                : "bg-[#0D121C]/94 border-[#1F2B3E] text-slate-100 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
            }`}
          >
            {/* 1. Header Papan + Tombol Lock/Minimize Rail */}
            <div className="flex flex-col gap-1">
              {isRenamingBoard ? (
                <div className="flex items-center gap-1 px-0.5">
                  <input
                    id="canvas-board-title-input"
                    name="canvas-board-title"
                    type="text"
                    autoFocus
                    value={boardTitleDraft}
                    onChange={(e) => setBoardTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCommitRenameBoard();
                      if (e.key === "Escape") setIsRenamingBoard(false);
                    }}
                    onBlur={handleCommitRenameBoard}
                    className={`h-8 flex-1 min-w-0 px-2 rounded-[6px] border text-xs font-medium ${RAIL_FOCUS_RING} ${
                      isWarm
                        ? "bg-white border-[#1E7B85] text-[#1D1B18]"
                        : "bg-[#111622] border-[#2DD4BF] text-slate-100"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleCommitRenameBoard}
                    className={`h-8 w-8 shrink-0 rounded-[6px] bg-[#1E7B85] text-white flex items-center justify-center ${RAIL_FOCUS_RING}`}
                    title="Simpan nama papan"
                    aria-label="Simpan nama papan"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsBoardMenuOpen((prev) => !prev)}
                    className={`relative h-9 flex-1 min-w-0 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-semibold transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                      isBoardMenuOpen
                        ? isWarm
                          ? "bg-[#1E7B85]/14 text-[#115E59]"
                          : "bg-[#1E7B85]/22 text-[#2DD4BF]"
                        : isWarm
                          ? "hover:bg-[#EFECE3] text-[#1D1B18]"
                          : "hover:bg-[#161F2E] text-slate-100"
                    }`}
                    title={`Kelola papan: ${activeBoard.title} (${activeBoard.nodes.length} item)`}
                    aria-expanded={isBoardMenuOpen}
                    aria-haspopup="dialog"
                    aria-label={`Kelola papan ${activeBoard.title}`}
                  >
                    <span className="relative w-5 h-5 shrink-0 flex items-center justify-center">
                      <FolderKanban className="w-4 h-4 text-[#1E7B85]" aria-hidden="true" />
                      {!isRailExpanded && (
                        <span
                          className={`absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-mono font-bold flex items-center justify-center tnum ${
                            isWarm
                              ? "bg-[#1E7B85] text-white"
                              : "bg-[#2DD4BF] text-[#080A0F]"
                          }`}
                        >
                          {activeBoard.nodes.length}
                        </span>
                      )}
                    </span>

                    <AnimatePresence initial={false}>
                      {isRailExpanded && (
                        <motion.span
                          key="rail-board-label"
                          variants={LABEL_VARIANTS}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          transition={flyoutTransition}
                          className="flex-1 min-w-0 flex items-center justify-between gap-1.5"
                        >
                          <span className="truncate text-left">{activeBoard.title}</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span
                              className={`font-mono text-[10px] tnum px-1.5 py-0.5 rounded-[4px] ${
                                isWarm
                                  ? "bg-[#EFECE3] text-[#5C564C]"
                                  : "bg-[#172030] text-slate-300"
                              }`}
                            >
                              {activeBoard.nodes.length}
                            </span>
                            <ChevronRight
                              className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                                isBoardMenuOpen ? "rotate-90" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>

                  {isRailExpanded && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsRailPinned((prev) => {
                          const next = !prev;
                          if (!next) {
                            setIsRailHovered(false);
                            setIsRailFocused(false);
                          }
                          return next;
                        });
                      }}
                      className={`h-8 w-7 shrink-0 rounded-[6px] flex items-center justify-center transition-colors ${RAIL_FOCUS_RING} ${
                        isRailPinned
                          ? isWarm
                            ? "bg-[#1E7B85]/14 text-[#1E7B85]"
                            : "bg-[#1E7B85]/22 text-[#2DD4BF]"
                          : isWarm
                            ? "text-[#787165] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                            : "text-slate-400 hover:bg-[#161F2E] hover:text-slate-100"
                      }`}
                      title={
                        isRailPinned
                          ? "Lepas kunci panel samping (otomatis mengecil)"
                          : "Kunci panel samping tetap terbuka"
                      }
                      aria-label={isRailPinned ? "Lepas kunci panel samping" : "Kunci panel samping"}
                    >
                      {isRailPinned ? (
                        <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div
              className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`}
            />

            {/* 2. Mode Alat: Geser & Tali Merah */}
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  setToolMode("select");
                  setConnectSourceNodeId(null);
                }}
                className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  toolMode === "select"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isWarm
                      ? "text-[#4D473E] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                      : "text-slate-300 hover:bg-[#161F2E] hover:text-white"
                }`}
                title="Mode Geser & Pilih Kartu"
                aria-label="Geser"
                aria-pressed={toolMode === "select"}
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <MousePointer2 className="w-4 h-4" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">Geser</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setToolMode("connect");
                  setSelectedEdgeId(null);
                }}
                className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  toolMode === "connect"
                    ? "bg-[#E11D48] text-white shadow-sm"
                    : isWarm
                      ? "text-[#4D473E] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                      : "text-slate-300 hover:bg-[#161F2E] hover:text-white"
                }`}
                title="Mode Tali Merah: hubungkan dua kartu"
                aria-label="Tali Merah"
                aria-pressed={toolMode === "connect"}
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <GitBranch className="w-4 h-4" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">Tali Merah</span>}
              </button>
            </div>

            <div
              className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`}
            />

            {/* 3. Tambah Kartu: Chart, Berita, Catatan, Zona */}
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() =>
                  setInsertDrawer((prev) => ({
                    open: !(prev.open && prev.tab === "stock"),
                    tab: "stock",
                  }))
                }
                className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  insertDrawer.open && insertDrawer.tab === "stock"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isWarm
                      ? "text-[#2A2723] hover:bg-[#EFECE3]"
                      : "text-slate-200 hover:bg-[#161F2E]"
                }`}
                title="Tambah Mini-Chart Saham BEI"
                aria-label="Tambah Chart"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <TrendingUp
                    className={`w-4 h-4 ${
                      insertDrawer.open && insertDrawer.tab === "stock"
                        ? "text-white"
                        : "text-[#1E7B85]"
                    }`}
                    aria-hidden="true"
                  />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">+ Chart</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setInsertDrawer((prev) => ({
                    open: !(prev.open && prev.tab === "news"),
                    tab: "news",
                  }))
                }
                className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  insertDrawer.open && insertDrawer.tab === "news"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isWarm
                      ? "text-[#2A2723] hover:bg-[#EFECE3]"
                      : "text-slate-200 hover:bg-[#161F2E]"
                }`}
                title="Tambah Kliping Berita Live"
                aria-label="Tambah Berita"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <Newspaper
                    className={`w-4 h-4 ${
                      insertDrawer.open && insertDrawer.tab === "news"
                        ? "text-white"
                        : "text-amber-600"
                    }`}
                    aria-hidden="true"
                  />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">+ Berita</span>}
              </button>

              <button
                type="button"
                onClick={handleAddNoteNode}
                className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#2A2723] hover:bg-[#EFECE3]"
                    : "text-slate-200 hover:bg-[#161F2E]"
                }`}
                title="Tambah Catatan Tesis"
                aria-label="Tambah Catatan"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <StickyNote className="w-4 h-4 text-amber-500" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">+ Catatan</span>}
              </button>

              <button
                type="button"
                onClick={handleAddZoneNode}
                className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#2A2723] hover:bg-[#EFECE3]"
                    : "text-slate-200 hover:bg-[#161F2E]"
                }`}
                title="Tambah Zona Pengelompokan"
                aria-label="Tambah Zona"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <SquareDashed className="w-4 h-4 text-slate-500" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">+ Zona</span>}
              </button>
            </div>

            <div
              className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`}
            />

            {/* 4. Utilitas Meja: Undo, Tema (Warm Desk <-> Obsidian), Ekspor & Impor JSON */}
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden disabled:opacity-35 ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#4D473E] hover:bg-[#EFECE3]"
                    : "text-slate-300 hover:bg-[#161F2E]"
                }`}
                title="Batalkan perubahan terakhir (Ctrl+Z)"
                aria-label="Undo"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">Undo</span>}
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden disabled:opacity-35 ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#4D473E] hover:bg-[#EFECE3]"
                    : "text-slate-300 hover:bg-[#161F2E]"
                }`}
                title="Ulangi perubahan yang dibatalkan (Ctrl+Shift+Z / Ctrl+Y)"
                aria-label="Redo"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">Redo</span>}
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#4D473E] hover:bg-[#EFECE3]"
                    : "text-slate-300 hover:bg-[#161F2E]"
                }`}
                title="Ganti tema meja Canvas (Warm Desk / Obsidian)"
                aria-label={isWarm ? "Ganti ke tema Obsidian" : "Ganti ke tema Warm Desk"}
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  {isWarm ? (
                    <Moon className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  )}
                </span>
                {isRailExpanded && (
                  <span className="whitespace-nowrap">
                    {isWarm ? "Obsidian" : "Warm Desk"}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#4D473E] hover:bg-[#EFECE3]"
                    : "text-slate-300 hover:bg-[#161F2E]"
                }`}
                title="Ekspor papan ke file .json"
                aria-label="Ekspor JSON"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">Ekspor JSON</span>}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-[#4D473E] hover:bg-[#EFECE3]"
                    : "text-slate-300 hover:bg-[#161F2E]"
                }`}
                title="Impor papan dari file .json"
                aria-label="Impor JSON"
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                {isRailExpanded && <span className="whitespace-nowrap">Impor JSON</span>}
              </button>
            </div>
          </motion.aside>

          {/* BOARD MANAGER FLYOUT — Sibling di samping kanan rail, 100% bebas clipping & scrollbar terisolasi */}
          <AnimatePresence>
            {isBoardMenuOpen && (
              <motion.div
                key="board-manager-flyout"
                role="dialog"
                aria-label="Kelola Papan Investigasi"
                data-canvas-scrollable="true"
                variants={FLYOUT_VARIANTS}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={flyoutTransition}
                className={`pointer-events-auto w-[min(272px,calc(100vw-88px))] max-h-[calc(100vh-92px)] rounded-[10px] border shadow-2xl overflow-hidden flex flex-col text-xs ${
                  isWarm
                    ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
                    : "bg-[#111622] border-[#233044] text-slate-100"
                }`}
              >
                <div
                  className={`px-3 py-2.5 border-b flex items-center justify-between text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                    isWarm
                      ? "bg-[#F4F0E6] border-[#E4DEC9] text-[#6B6456]"
                      : "bg-[#0B0F17] border-[#1C2536] text-slate-400"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {isAuthenticated && (
                      <Cloud
                        className={`w-3 h-3 ${
                          syncStatus === "error"
                            ? "text-rose-500"
                            : syncStatus === "saving"
                              ? "text-amber-500 animate-pulse"
                              : "text-[#1E7B85]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {isAuthenticated ? "Papan Cloud" : "Papan Lokal"} ({workspace.boards.length}/
                      {MAX_CANVAS_BOARDS})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsBoardMenuOpen(false);
                      setBoardTitleDraft(activeBoard.title);
                      setIsRenamingBoard(true);
                    }}
                    className={`text-[#1E7B85] hover:underline font-sans normal-case font-semibold rounded px-1 ${RAIL_FOCUS_RING}`}
                  >
                    Ubah Nama
                  </button>
                </div>

                <div
                  className="max-h-52 overflow-y-auto py-1"
                  style={{ colorScheme: isWarm ? "light" : "dark" }}
                >
                  {workspace.boards.map((board) => {
                    const isActive = board.id === activeBoard.id;
                    return (
                      <button
                        key={board.id}
                        type="button"
                        onClick={() => handleSelectBoard(board.id)}
                        title={board.title}
                        className={`w-full px-3 py-2 flex items-center justify-between text-left transition-colors ${RAIL_FOCUS_RING} ${
                          isActive
                            ? isWarm
                              ? "bg-[#1E7B85]/12 text-[#115E59] font-semibold"
                              : "bg-[#1E7B85]/20 text-[#2DD4BF] font-semibold"
                            : isWarm
                              ? "hover:bg-[#F3EFE4]"
                              : "hover:bg-[#172030]"
                        }`}
                      >
                        <span className="truncate pr-2">{board.title}</span>
                        <span className="font-mono text-[10px] opacity-70 shrink-0 tnum">
                          {board.nodes.length} item
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className={`p-1.5 border-t space-y-1 shrink-0 ${
                    isWarm
                      ? "border-[#E4DEC9] bg-[#F8F5EC]"
                      : "border-[#1C2536] bg-[#0B0F17]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleCreateNewBoard}
                    disabled={workspace.boards.length >= MAX_CANVAS_BOARDS}
                    className={`w-full px-2.5 py-2 rounded-[6px] flex items-center gap-2 transition-colors disabled:opacity-40 ${RAIL_FOCUS_RING} ${
                      isWarm ? "hover:bg-[#ECE7DA]" : "hover:bg-[#172030]"
                    }`}
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#1E7B85] shrink-0" aria-hidden="true" />
                    <span>
                      {workspace.boards.length >= MAX_CANVAS_BOARDS
                        ? "Slot Papan Penuh (5/5)"
                        : "+ Papan Investigasi Baru"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadStarterTemplate}
                    className={`w-full px-2.5 py-2 rounded-[6px] flex items-center gap-2 transition-colors ${RAIL_FOCUS_RING} ${
                      isWarm ? "hover:bg-[#ECE7DA]" : "hover:bg-[#172030]"
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                    <span>Muat Template Contoh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteCurrentBoard}
                    className={`w-full px-2.5 py-2 rounded-[6px] flex items-center gap-2 transition-colors ${RAIL_FOCUS_RING} ${
                      isWarm
                        ? "text-rose-700 hover:bg-rose-50"
                        : "text-rose-400 hover:bg-rose-950/40"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {workspace.boards.length > 1
                        ? "Hapus Papan Ini"
                        : "Bersihkan Papan"}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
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
                isSelected={selectedNodeId === node.id}
                isDragging={draggingNodeId === node.id}
                isConnectSource={connectSourceNodeId === node.id}
                isConnectMode={toolMode === "connect" || Boolean(connectSourceNodeId)}
                dragTilt={draggingNodeId === node.id ? dragTilt : undefined}
                onSelect={handleSelectNode}
                onCardPointerDown={handleCardPointerDown}
                onPinPointerDown={handlePinPointerDown}
                onPinClick={handlePinClick}
                onResizeZonePointerDown={handleResizeZonePointerDown}
                onUpdateNode={handleUpdateNode}
                onDeleteNode={handleDeleteNode}
                onOpenTickerInTerminal={onOpenTickerInTerminal}
              />
            ))}
          </div>

          {/* 2. Stacking Layer Tali Catenary & Pill Label (selalu di z-20 di atas seluruh kartu) */}
          <div className="relative z-20">
            <svg
              aria-label="Tali penghubung investigasi"
              className="absolute top-0 left-0 overflow-visible pointer-events-none"
              style={{ width: 1, height: 1 }}
            >
              <defs>
                <filter
                  id="canvas-string-shadow"
                  x="-30%"
                  y="-30%"
                  width="160%"
                  height="160%"
                >
                  <feDropShadow
                    dx="0"
                    dy="5"
                    stdDeviation="3"
                    floodColor={isWarm ? "#2A241E" : "#000000"}
                    floodOpacity={isWarm ? "0.28" : "0.62"}
                  />
                </filter>
                {(["red", "teal", "amber"] as CanvasEdgeTone[]).map((tone) => (
                  <marker
                    key={`arrow-${tone}`}
                    id={`canvas-arrow-${tone}`}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 L 2.2 5 z" fill={EDGE_TONE_META[tone].stroke} />
                  </marker>
                ))}
              </defs>

              {renderedEdges.map(({ edge, fromPt, toPt, geom }) => {
                const meta = EDGE_TONE_META[edge.tone];
                const isSelected = selectedEdgeId === edge.id;
                const isDirected = edge.directed !== false;
                const isDashed = edge.style === "dashed";

                return (
                  <g key={edge.id} data-edge-ui="true">
                    {/* Hit area lebar supaya mudah diklik */}
                    <path
                      d={geom.d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={18}
                      className="pointer-events-auto cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedNodeId(null);
                      }}
                    />
                    {/* Halo saat terpilih */}
                    {isSelected && (
                      <path
                        d={geom.d}
                        fill="none"
                        stroke={meta.glow}
                        strokeWidth={7}
                        strokeLinecap="round"
                      />
                    )}
                    {/* Tali utama catenary dengan bayangan fisik */}
                    <path
                      d={geom.d}
                      fill="none"
                      stroke={meta.stroke}
                      strokeWidth={isSelected ? 3 : 2.3}
                      strokeDasharray={isDashed ? "7 5" : undefined}
                      strokeLinecap="round"
                      markerEnd={isDirected ? `url(#canvas-arrow-${edge.tone})` : undefined}
                      filter="url(#canvas-string-shadow)"
                    />
                    {/* Simpul kecil di pangkal pin (dan ujung pin saat tanpa panah) */}
                    <circle cx={fromPt.x} cy={fromPt.y} r={3.2} fill={meta.stroke} />
                    {!isDirected && (
                      <circle cx={toPt.x} cy={toPt.y} r={3.2} fill={meta.stroke} />
                    )}
                  </g>
                );
              })}

              {/* Preview tali saat sedang ditarik dari pin */}
              {liveWireGeometry && (
                <path
                  d={liveWireGeometry.d}
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth={2.4}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
              )}
            </svg>

            {/* 3. Midpoint Label Badges pada setiap Tali (clickable HTML pills agar tajam & mudah diklik) */}
            {renderedEdges.map(({ edge, geom }) => {
              const meta = EDGE_TONE_META[edge.tone];
              const isSelected = selectedEdgeId === edge.id;

              return (
                <button
                  key={`label-${edge.id}`}
                  type="button"
                  data-edge-ui="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedEdgeId(edge.id);
                    setSelectedNodeId(null);
                  }}
                  style={{
                    transform: `translate3d(${geom.midX}px, ${geom.midY}px, 0) translate(-50%, -50%)`,
                    zIndex: isSelected ? 2 : 1,
                  }}
                  className={`absolute top-0 left-0 px-2.5 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap shadow-md transition hover:scale-105 ${
                    isWarm ? meta.badgeWarm : meta.badgeDark
                  } ${isSelected ? "ring-2 ring-white/40 scale-105" : ""}`}
                  title="Klik untuk ubah label atau warna tali"
                >
                  {edge.label || "Hubungan"}
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty State saat papan kosong */}
        {activeBoard.nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div
              className={`pointer-events-auto max-w-md w-full rounded-[4px] border p-6 text-center space-y-3 shadow-xl ${
                isWarm
                  ? "bg-[#FCFBF7]/95 border-[#DDD7C9]"
                  : "bg-[#111622]/95 border-[#223045]"
              }`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#2DD4BF]">
                Meja Investigasi Kosong
              </p>
              <h2 className="text-base font-semibold">
                Mulai rangkai benang merah riset pasar
              </h2>
              <p
                className={`text-xs leading-relaxed ${
                  isWarm ? "text-[#5C564C]" : "text-slate-400"
                }`}
              >
                Tambahkan kliping berita, mini-chart saham BEI, dan catatan tesis — lalu tarik dari pin merah di atas kartu untuk menghubungkannya.
              </p>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadStarterTemplate}
                  className="px-3 py-1.5 rounded-[3px] bg-[#1E7B85] hover:bg-[#186870] text-white text-xs font-medium transition"
                >
                  Muat Contoh Investigasi
                </button>
                <button
                  type="button"
                  onClick={() => setInsertDrawer({ open: true, tab: "stock" })}
                  className={`px-3 py-1.5 rounded-[3px] border text-xs font-medium transition ${
                    isWarm
                      ? "bg-white hover:bg-[#F3EFE4] border-[#D8D1C2]"
                      : "bg-[#0D131E] hover:bg-[#172030] border-[#253247]"
                  }`}
                >
                  + Tambah Chart Saham
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Connect Banner */}
        {connectSourceNodeId && (
          <div
            data-edge-ui="true"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-[#E11D48] text-white text-xs font-medium shadow-xl flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>Pilih pin atau kartu tujuan untuk menarik tali merah</span>
            <button
              type="button"
              onClick={() => setConnectSourceNodeId(null)}
              className="ml-1 rounded-full p-0.5 hover:bg-white/20"
              aria-label="Batalkan sambung tali"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Zone Group-Drag Indicator */}
        {draggingZoneChildCount > 0 && (
          <div
            className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full border text-[11px] font-medium shadow-lg flex items-center gap-1.5 ${
              isWarm
                ? "bg-[#FCFBF7]/95 border-[#D8D1C2] text-[#1D1B18]"
                : "bg-[#111622]/95 border-[#253349] text-slate-100"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#1E7B85]" />
            <span>
              Zona + {draggingZoneChildCount} kartu ikut · tahan{" "}
              <kbd className="font-mono font-semibold">Alt</kbd> untuk bingkai saja
            </span>
          </div>
        )}

        {/* Floating Edge Inspector saat sebuah tali diklik */}
        {selectedEdge && (
          <div
            data-edge-ui="true"
            className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-40 w-fit max-w-[94vw] rounded-[4px] border p-2 shadow-2xl flex flex-wrap lg:flex-nowrap items-center gap-1.5 ${
              isWarm
                ? "bg-[#FCFBF7]/98 border-[#D8D1C2] text-[#1D1B18]"
                : "bg-[#111622]/98 border-[#253349] text-slate-100"
            }`}
          >
            <input
              id="canvas-edge-label-input"
              name="canvas-edge-label"
              type="text"
              value={selectedEdge.label}
              maxLength={80}
              onChange={(e) => {
                const value = e.target.value;
                mutateActiveBoard(
                  (b) => ({
                    ...b,
                    updatedAt: new Date().toISOString(),
                    edges: b.edges.map((edge) =>
                      edge.id === selectedEdge.id ? { ...edge, label: value } : edge
                    ),
                  }),
                  { persist: "debounced" }
                );
              }}
              placeholder="Label kausal (cth: Suku bunga ↑ → NIM)"
              className={`flex-1 min-w-[150px] lg:w-[190px] lg:flex-none h-8 px-2.5 rounded-[3px] border text-xs outline-none ${
                isWarm
                  ? "bg-white border-[#D8D1C2] focus:border-[#1E7B85]"
                  : "bg-[#0B0F17] border-[#223045] focus:border-[#2DD4BF]"
              }`}
            />

            {/* Tone Switcher */}
            <div className="flex items-center gap-1">
              {(["red", "teal", "amber"] as CanvasEdgeTone[]).map((tone) => {
                const meta = EDGE_TONE_META[tone];
                const active = selectedEdge.tone === tone;
                return (
                  <button
                    key={tone}
                    type="button"
                    onClick={() =>
                      mutateActiveBoard((b) => ({
                        ...b,
                        updatedAt: new Date().toISOString(),
                        edges: b.edges.map((edge) =>
                          edge.id === selectedEdge.id ? { ...edge, tone } : edge
                        ),
                      }))
                    }
                    className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1.5 transition ${
                      active
                        ? isWarm
                          ? "bg-[#EFECE3] border-[#1D1B18]/40"
                          : "bg-[#1C2638] border-slate-400/50"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: meta.stroke }}
                    />
                    <span className="hidden sm:inline">{meta.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Arrow & Line Style Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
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
                aria-pressed={selectedEdge.directed !== false}
                title={
                  selectedEdge.directed !== false
                    ? "Matikan ujung panah"
                    : "Aktifkan panah arah sebab → akibat"
                }
                className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition ${
                  selectedEdge.directed !== false
                    ? isWarm
                      ? "bg-[#EFECE3] border-[#1D1B18]/40 text-[#1D1B18]"
                      : "bg-[#1C2638] border-slate-400/50 text-slate-100"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Panah</span>
              </button>

              {selectedEdge.directed !== false && (
                <button
                  type="button"
                  onClick={() =>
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
                  title="Balik arah panah (A ⇄ B)"
                  aria-label="Balik arah panah"
                  className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition ${
                    isWarm
                      ? "border-[#D8D1C2] hover:bg-[#EFECE3]"
                      : "border-[#253349] hover:bg-[#1C2638]"
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const nextStyle: CanvasEdgeStyle =
                    selectedEdge.style === "dashed" ? "solid" : "dashed";
                  mutateActiveBoard(
                    (b) => ({
                      ...b,
                      updatedAt: new Date().toISOString(),
                      edges: b.edges.map((edge) =>
                        edge.id === selectedEdge.id ? { ...edge, style: nextStyle } : edge
                      ),
                    }),
                    { recordUndo: true }
                  );
                }}
                aria-pressed={selectedEdge.style === "dashed"}
                title={
                  selectedEdge.style === "dashed"
                    ? "Ubah ke garis Solid (Kausal)"
                    : "Ubah ke garis Putus-putus (Hipotesis/Korelasi)"
                }
                className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition ${
                  selectedEdge.style === "dashed"
                    ? isWarm
                      ? "bg-[#EFECE3] border-[#1D1B18]/40 text-[#1D1B18]"
                      : "bg-[#1C2638] border-slate-400/50 text-slate-100"
                    : isWarm
                      ? "border-[#D8D1C2] hover:bg-[#EFECE3]"
                      : "border-[#253349] hover:bg-[#1C2638]"
                }`}
              >
                <span className="font-mono text-[10px]">
                  {selectedEdge.style === "dashed" ? "- - -" : "───"}
                </span>
                <span className="hidden md:inline">
                  {selectedEdge.style === "dashed" ? "Putus" : "Solid"}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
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
              className="h-8 px-2 rounded-[3px] text-rose-500 hover:bg-rose-500/15 transition flex items-center gap-1 text-xs"
              title="Hapus tali ini"
              aria-label="Hapus tali"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedEdgeId(null)}
              className="h-8 w-8 rounded-[3px] opacity-65 hover:opacity-100 flex items-center justify-center"
              aria-label="Tutup editor tali"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Toast feedback ringan dengan tombol Urungkan (Undo) inline untuk aksi destruktif */}
        <AnimatePresence>
          {statusToast && (
            <motion.div
              key="canvas-status-toast"
              role="status"
              variants={TOAST_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={flyoutTransition}
              onPointerDown={(e) => e.stopPropagation()}
              className={`pointer-events-auto absolute ${
                connectSourceNodeId ? "top-14" : "top-3"
              } left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full border text-xs shadow-lg whitespace-nowrap flex items-center gap-2.5 ${
                isWarm
                  ? "bg-[#FCFBF7]/96 border-[#D8D1C2] text-[#2A2723]"
                  : "bg-[#111622]/96 border-[#253349] text-slate-200"
              }`}
            >
              <span>{statusToast.message}</span>
              {statusToast.canUndo && undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${RAIL_FOCUS_RING} ${
                    isWarm
                      ? "bg-[#1E7B85] hover:bg-[#17646D] text-white"
                      : "bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#080A0F]"
                  }`}
                >
                  Urungkan
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom-Left Subtle Keyboard Hint */}
        <div
          className={`hidden md:flex items-center gap-3 absolute bottom-3 left-[76px] z-20 px-2.5 py-1 rounded-[5px] border text-[10px] font-mono ${
            isWarm
              ? "bg-[#FAF8F2]/88 border-[#DDD7C9] text-[#6B6456]"
              : "bg-[#0B0F17]/82 border-[#1A2230] text-slate-400"
          }`}
        >
          <span>Seret latar: Geser</span>
          <span>•</span>
          <span>Scroll: Zoom</span>
          <span>•</span>
          <span>Tarik pin merah: Sambung tali</span>
        </div>

        {/* Bottom-Right Minimap & Zoom Controls */}
        <div className="absolute bottom-3 right-3 z-30 flex flex-col items-end gap-2">
          {/* Minimap (desktop & tablet) */}
          <div
            onClick={handleMinimapClick}
            title="Klik minimap untuk loncat ke area papan"
            className={`hidden sm:block relative rounded-[4px] border overflow-hidden cursor-pointer shadow-xl ${
              isWarm
                ? "bg-[#FAF8F2]/92 border-[#D8D1C2]"
                : "bg-[#0B0F17]/92 border-[#1F2A3C]"
            }`}
            style={{ width: minimapData.mapW, height: minimapData.mapH }}
          >
            {activeBoard.nodes.map((n) => {
              const x = n.x * minimapData.scale + minimapData.offsetX;
              const y = n.y * minimapData.scale + minimapData.offsetY;
              const w = Math.max(4, n.width * minimapData.scale);
              const h = Math.max(
                3,
                (n.type === "zone" ? n.height : n.type === "stock" ? 220 : 185) *
                  minimapData.scale
              );
              const colorClass =
                n.type === "zone"
                  ? isWarm
                    ? "border border-[#1E7B85]/50 bg-[#1E7B85]/10"
                    : "border border-[#2DD4BF]/40 bg-[#2DD4BF]/10"
                  : n.type === "stock"
                    ? "bg-[#2DD4BF]/80"
                    : n.type === "news"
                      ? "bg-[#E11D48]/80"
                      : "bg-amber-400/80";
              return (
                <div
                  key={`mm-${n.id}`}
                  className={`absolute rounded-[1px] ${colorClass}`}
                  style={{ left: x, top: y, width: w, height: h }}
                />
              );
            })}

            {/* Viewport frame indicator */}
            <div
              className="absolute border border-[#2DD4BF] bg-[#2DD4BF]/10 pointer-events-none"
              style={{
                left: minimapData.viewportRect.x,
                top: minimapData.viewportRect.y,
                width: Math.max(12, minimapData.viewportRect.w),
                height: Math.max(10, minimapData.viewportRect.h),
              }}
            />
          </div>

          {/* Zoom Pill + Fit All */}
          <div
            className={`flex items-center rounded-[4px] border shadow-lg overflow-hidden text-xs font-mono tnum ${
              isWarm
                ? "bg-[#FAF8F2]/95 border-[#D8D1C2] text-[#2A2723]"
                : "bg-[#0B0F17]/95 border-[#1F2A3C] text-slate-200"
            }`}
          >
            <button
              type="button"
              onClick={() => handleStepZoom(0.88)}
              className={`h-8 w-8 flex items-center justify-center transition ${
                isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#172030]"
              }`}
              title="Perkecil"
              aria-label="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                mutateActiveBoard((b) => ({
                  ...b,
                  viewport: { ...b.viewport, zoom: 1 },
                }))
              }
              className={`h-8 px-2 text-[11px] border-x transition ${
                isWarm
                  ? "border-[#DDD7C9] hover:bg-[#EFECE3]"
                  : "border-[#1F2A3C] hover:bg-[#172030]"
              }`}
              title="Reset zoom 100%"
            >
              {Math.round(activeBoard.viewport.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleStepZoom(1.14)}
              className={`h-8 w-8 flex items-center justify-center transition ${
                isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#172030]"
              }`}
              title="Perbesar"
              aria-label="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitAll}
              className={`h-8 px-2.5 border-l flex items-center gap-1 font-sans text-[11px] font-medium transition ${
                isWarm
                  ? "border-[#DDD7C9] hover:bg-[#EFECE3]"
                  : "border-[#1F2A3C] hover:bg-[#172030]"
              }`}
              title="Sesuaikan tampilan ke semua kartu"
            >
              <Maximize2 className="w-3 h-3 text-[#2DD4BF]" />
              <span>Fit All</span>
            </button>
          </div>
        </div>

        {/* Slide-Over Insert Drawer (+ Chart / + Berita) */}
        <CanvasInsertDrawer
          key={`${insertDrawer.open ? "open" : "closed"}-${insertDrawer.tab}`}
          isOpen={insertDrawer.open}
          initialTab={insertDrawer.tab}
          boardTheme={activeBoard.theme}
          quotes={quotes}
          liveNewsItems={liveNewsItems}
          pinnedTickers={pinnedTickers}
          pinnedArticleIds={pinnedArticleIds}
          onAddStock={handleAddStockFromDrawer}
          onAddNews={handleAddNewsFromDrawer}
          onClose={() => setInsertDrawer((prev) => ({ ...prev, open: false }))}
        />
      </div>
    </section>
  );
};
