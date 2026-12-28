"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CopyPlus,
  FileCode2,
  ImageDown,
  Lock,
  Maximize2,
  Minus,
  Moon,
  Plus,
  ScrollText,
  Sun,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { downloadCanvasPng, downloadCanvasSvg } from "@/lib/canvas-export";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { PublicCanvasSnapshot } from "@/lib/user-data-server";
import type { MarketTickerItem } from "@/types/market";
import {
  buildCanvasLedger,
  clampCanvasZoom,
  computeCatenaryPath,
  computeFitViewport,
  computeFocusNodeViewport,
  computeOffScreenDirectionalClusters,
  getCollapsedEnclosingZoneByNodeId,
  getNodePinAnchor,
  getZoneChildCounts,
  inferNodeEvidenceStatus,
  zoomViewportAroundPoint,
  type CanvasEvidenceStatus,
  type CanvasNode,
  type CanvasTheme,
  type CanvasViewport,
  type OffScreenDirectionalCluster,
} from "@/lib/research-canvas";
import { CanvasEdgeLayer } from "./CanvasEdgeLayer";
import { CanvasLedgerOverlay } from "./CanvasLedgerOverlay";
import { CanvasNodeCard } from "./CanvasNodeCard";

interface SharedCanvasViewerProps {
  snapshot: PublicCanvasSnapshot;
}

const NO_OP_UPDATE_NODE = () => {};
const NO_OP_STRING = () => {};
const NO_OP_POINTER = () => {};
const NO_OP_MOUSE = () => {};

function formatWibDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export const SharedCanvasViewer: React.FC<SharedCanvasViewerProps> = ({ snapshot }) => {
  const router = useRouter();
  const { importBoardIntoCanvasWorkspace } = useUserCloudData();

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 700,
  });

  const [theme, setTheme] = useState<CanvasTheme>(snapshot.theme);
  const [viewport, setViewport] = useState<CanvasViewport>(() =>
    computeFitViewport(snapshot.board.nodes, 1200, 700)
  );
  const hasAutoFittedRef = useRef(false);

  const [provider, setProvider] = useState<MarketProvider>("illustrative");
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [macroTickers, setMacroTickers] = useState<MarketTickerItem[]>([]);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [isCopyingBoard, setIsCopyingBoard] = useState(false);
  const [evidenceFilter, setEvidenceFilter] = useState<CanvasEvidenceStatus | "all">("all");
  const [isLedgerOpen, setIsLedgerOpen] = useState(false);
  const [ledgerTickerFilter, setLedgerTickerFilter] = useState<string | null>(null);

  const isWarm = theme === "warm";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";
      if (e.key.toLowerCase() === "l" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping) {
        e.preventDefault();
        setIsLedgerOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        if (isLedgerOpen) {
          if (ledgerTickerFilter !== null) {
            setLedgerTickerFilter(null);
          } else {
            setIsLedgerOpen(false);
          }
          return;
        }
        if (evidenceFilter !== "all") {
          setEvidenceFilter("all");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [evidenceFilter, isLedgerOpen, ledgerTickerFilter]);

  // ResizeObserver untuk menyesuaikan Fit All terhadap dimensi viewport nyata
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      setStageSize({ width: w, height: h });
      if (!hasAutoFittedRef.current) {
        hasAutoFittedRef.current = true;
        setViewport(computeFitViewport(snapshot.board.nodes, w, h));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [snapshot.board.nodes]);

  // Best-effort fetch quotes & macro live agar kartu Stock/Macro menampilkan data terbaru
  useEffect(() => {
    const controller = new AbortController();
    const tickers = Array.from(
      new Set(
        snapshot.board.nodes
          .filter((n): n is Extract<CanvasNode, { type: "stock" }> => n.type === "stock")
          .map((n) => n.ticker)
      )
    );

    if (tickers.length > 0) {
      fetch(`/api/market/quotes?tickers=${encodeURIComponent(tickers.join(","))}`, {
        signal: controller.signal,
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { provider?: MarketProvider; quotes?: Record<string, MarketQuote> } | null) => {
          if (!data || controller.signal.aborted) return;
          if (data.quotes) setQuotes(data.quotes);
          if (data.provider === "yahoo" || data.provider === "illustrative") {
            setProvider(data.provider);
          }
        })
        .catch(() => {});
    }

    fetch("/api/market/global", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tickers?: MarketTickerItem[] } | null) => {
        if (!data || controller.signal.aborted) return;
        if (Array.isArray(data.tickers)) setMacroTickers(data.tickers);
      })
      .catch(() => {});

    return () => controller.abort();
  }, [snapshot.board.nodes]);

  // Pointer Pan & Pinch Zoom
  const panStateRef = useRef<{
    kind: "pan" | "pinch";
    startX: number;
    startY: number;
    startViewport: CanvasViewport;
    startDistance: number;
  } | null>(null);
  const touchPtsRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const viewportRef = useRef(viewport);
  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && touchPtsRef.current.has(e.pointerId)) {
        touchPtsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      const interaction = panStateRef.current;
      if (!interaction) return;

      if (interaction.kind === "pinch") {
        const pts = Array.from(touchPtsRef.current.values());
        if (pts.length >= 2) {
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const ratio = interaction.startDistance > 0 ? dist / interaction.startDistance : 1;
          const rect = stageRef.current?.getBoundingClientRect();
          const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
          const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
          setViewport(
            zoomViewportAroundPoint(
              interaction.startViewport,
              interaction.startViewport.zoom * ratio,
              midX,
              midY
            )
          );
        }
        return;
      }

      const dx = e.clientX - interaction.startX;
      const dy = e.clientY - interaction.startY;
      setViewport({
        ...interaction.startViewport,
        x: Math.round(interaction.startViewport.x + dx),
        y: Math.round(interaction.startViewport.y + dy),
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      touchPtsRef.current.delete(e.pointerId);
      if (panStateRef.current) {
        panStateRef.current = null;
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
  }, []);

  // Wheel zoom around cursor
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-canvas-scrollable='true']")) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const focalX = e.clientX - rect.left;
      const focalY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.09 : 0.91;
      setViewport((prev) => zoomViewportAroundPoint(prev, prev.zoom * factor, focalX, focalY));
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const handleStagePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("a, button")) return;

    if (e.pointerType === "touch") {
      touchPtsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPtsRef.current.size >= 2) {
        const pts = Array.from(touchPtsRef.current.values());
        panStateRef.current = {
          kind: "pinch",
          startX: 0,
          startY: 0,
          startViewport: viewportRef.current,
          startDistance: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
        };
        return;
      }
    }

    if (e.button !== 0 && e.pointerType === "mouse") return;
    panStateRef.current = {
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      startViewport: viewportRef.current,
      startDistance: 0,
    };
  }, []);

  const nodeMap = useMemo(() => {
    const map = new Map<string, CanvasNode>();
    for (const n of snapshot.board.nodes) map.set(n.id, n);
    return map;
  }, [snapshot.board.nodes]);

  const sortedNodes = useMemo(() => {
    return [...snapshot.board.nodes].sort((a, b) => {
      if (a.type === "zone" && b.type !== "zone") return -1;
      if (a.type !== "zone" && b.type === "zone") return 1;
      return a.zIndex - b.zIndex;
    });
  }, [snapshot.board.nodes]);

  const collapsedEnclosingByNodeId = useMemo(
    () => getCollapsedEnclosingZoneByNodeId(snapshot.board.nodes),
    [snapshot.board.nodes]
  );

  const zoneChildCounts = useMemo(
    () => getZoneChildCounts(snapshot.board.nodes),
    [snapshot.board.nodes]
  );

  const visibleSortedNodes = useMemo(
    () => sortedNodes.filter((n) => !collapsedEnclosingByNodeId.has(n.id)),
    [sortedNodes, collapsedEnclosingByNodeId]
  );

  const renderedEdges = useMemo(() => {
    return snapshot.board.edges
      .map((edge) => {
        const fromZone = collapsedEnclosingByNodeId.get(edge.fromNodeId);
        const toZone = collapsedEnclosingByNodeId.get(edge.toNodeId);
        if (fromZone && toZone && fromZone.id === toZone.id) return null;
        const fromNode = fromZone ?? nodeMap.get(edge.fromNodeId);
        const toNode = toZone ?? nodeMap.get(edge.toNodeId);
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
  }, [snapshot.board.edges, nodeMap, collapsedEnclosingByNodeId]);

  const handleCopyBoardToWorkspace = () => {
    setIsCopyingBoard(true);
    const res = importBoardIntoCanvasWorkspace({
      ...snapshot.board,
      theme,
    });
    if (!res.imported) {
      setIsCopyingBoard(false);
      setCopiedNotice(
        res.isFull
          ? "Slot papan Canvas penuh (8/8). Hapus 1 papan dulu di Workspace."
          : "Gagal menyalin papan snapshot."
      );
      window.setTimeout(() => setCopiedNotice(null), 3500);
      return;
    }
    setCopiedNotice(`Disalin "${res.boardTitle}" ke Canvas Anda!`);
    window.setTimeout(() => {
      router.push("/?mode=canvas");
    }, 650);
  };

  const handleStepZoom = (factor: number) => {
    setViewport((prev) =>
      zoomViewportAroundPoint(
        prev,
        clampCanvasZoom(prev.zoom * factor),
        stageSize.width / 2,
        stageSize.height / 2
      )
    );
  };

  const handleFitAll = () => {
    setViewport(computeFitViewport(snapshot.board.nodes, stageSize.width, stageSize.height));
  };

  const handleOpenTickerInTerminal = (ticker: string) => {
    router.push(`/?mode=terminal&ticker=${encodeURIComponent(ticker)}`);
  };

  const gridStep = Math.max(12, Math.round(28 * viewport.zoom));
  const dotColor = isWarm ? "rgba(92,84,70,0.22)" : "rgba(148,163,184,0.16)";
  const exportBoard = useMemo(() => ({ ...snapshot.board, theme }), [snapshot.board, theme]);
  const ledgerSummary = useMemo(() => buildCanvasLedger(snapshot.board), [snapshot.board]);
  const offScreenClusters = useMemo(
    () =>
      computeOffScreenDirectionalClusters(
        visibleSortedNodes,
        viewport,
        stageSize.width,
        stageSize.height,
        evidenceFilter
      ),
    [visibleSortedNodes, viewport, stageSize.width, stageSize.height, evidenceFilter]
  );

  const handleFocusNode = useCallback(
    (node: CanvasNode) => {
      setViewport(
        computeFocusNodeViewport(node, stageSize.width, stageSize.height, viewport.zoom)
      );
    },
    [stageSize.height, stageSize.width, viewport.zoom]
  );

  const handleFocusCluster = useCallback(
    (cluster: OffScreenDirectionalCluster) => {
      const target = nodeMap.get(cluster.nearestNodeId);
      if (target) handleFocusNode(target);
    },
    [handleFocusNode, nodeMap]
  );

  return (
    <div
      className={`min-h-screen h-screen flex flex-col overflow-hidden select-none transition-colors ${
        isWarm ? "bg-[#F2EFE7] text-[#1D1B18]" : "bg-[#090C12] text-slate-100"
      }`}
    >
      {/* Header Read-Only Snapshot (Zero AI Clutter) */}
      <header
        className={`h-14 shrink-0 border-b px-3 sm:px-5 flex items-center justify-between gap-3 z-30 ${
          isWarm
            ? "bg-[#FCFBF7]/95 border-[#D8D1C2] text-[#1D1B18]"
            : "bg-[#0D121C]/95 border-[#1F2B3E] text-slate-100"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/?mode=canvas"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition shrink-0 ${
              isWarm
                ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3] text-[#1D1B18]"
                : "bg-[#111622] border-[#253247] hover:bg-[#192334] text-slate-200"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Canvas Saya</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-serif font-bold text-sm sm:text-base truncate">
                {snapshot.title}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                  isWarm
                    ? "bg-[#EFECE3] border-[#D8D1C2] text-[#5C564C]"
                    : "bg-[#151D2B] border-[#253247] text-slate-300"
                }`}
              >
                <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Read-Only</span>
              </span>
            </div>
            <p
              className={`text-[10.5px] font-mono truncate ${
                isWarm ? "text-[#676E7E]" : "text-slate-400"
              }`}
            >
              Oleh {snapshot.authorLabel} · {snapshot.board.nodes.length} kartu ·{" "}
              {formatWibDate(snapshot.createdAt)} WIB
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsLedgerOpen((prev) => !prev)}
            aria-pressed={isLedgerOpen}
            title="Buka The Ledger (Read-Only)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition ${
              isLedgerOpen
                ? "bg-[#1E7B85] border-[#1E7B85] text-white"
                : isWarm
                ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                : "bg-[#111622] border-[#253247] hover:bg-[#192334]"
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">The Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === "warm" ? "obsidian" : "warm"))}
            title="Ganti tema tampilan (Warm Desk / Obsidian)"
            aria-label={isWarm ? "Ganti ke tema Obsidian" : "Ganti ke tema Warm Desk"}
            className={`p-2 rounded-[6px] border transition ${
              isWarm
                ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3] text-[#1D1B18]"
                : "bg-[#111622] border-[#253247] hover:bg-[#192334] text-slate-200"
            }`}
          >
            {isWarm ? (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void downloadCanvasPng(exportBoard, quotes, macroTickers, 2, { provider })}
            title="Unduh gambar papan (.png)"
            aria-label="Ekspor PNG"
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition ${
              isWarm
                ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                : "bg-[#111622] border-[#253247] hover:bg-[#192334]"
            }`}
          >
            <ImageDown className="w-3.5 h-3.5 text-[#1E7B85]" aria-hidden="true" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={() => downloadCanvasSvg(exportBoard, quotes, macroTickers, { provider })}
            title="Unduh vektor papan (.svg)"
            aria-label="Ekspor SVG"
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition ${
              isWarm
                ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                : "bg-[#111622] border-[#253247] hover:bg-[#192334]"
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>SVG</span>
          </button>

          <button
            type="button"
            disabled={isCopyingBoard}
            onClick={handleCopyBoardToWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#1E7B85] hover:bg-[#17646D] text-white text-xs font-semibold transition shadow-sm disabled:opacity-60"
          >
            {isCopyingBoard ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Salin ke Canvas Saya</span>
          </button>
        </div>
      </header>

      {/* Canvas Stage Read-Only */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        className="relative flex-1 overflow-hidden touch-none cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage: `radial-gradient(${dotColor} 1.2px, transparent 1.2px)`,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${viewport.x % gridStep}px ${viewport.y % gridStep}px`,
        }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
            willChange: "transform",
          }}
        >
          <div className="relative z-10">
            {visibleSortedNodes.map((node) => (
              <CanvasNodeCard
                key={node.id}
                node={node}
                boardTheme={theme}
                provider={provider}
                quotes={quotes}
                macroTickers={macroTickers}
                collapsedChildCount={
                  node.type === "zone" ? (zoneChildCounts.get(node.id) ?? 0) : undefined
                }
                isSelected={false}
                isDragging={false}
                isConnectSource={false}
                isConnectMode={false}
                isDimmed={
                  evidenceFilter !== "all" &&
                  node.type !== "zone" &&
                  inferNodeEvidenceStatus(node) !== evidenceFilter
                }
                readOnly={true}
                onSelect={NO_OP_STRING}
                onCardPointerDown={NO_OP_POINTER}
                onPinPointerDown={NO_OP_POINTER}
                onPinClick={NO_OP_MOUSE}
                onUpdateNode={NO_OP_UPDATE_NODE}
                onDeleteNode={NO_OP_STRING}
                onOpenTickerInTerminal={handleOpenTickerInTerminal}
              />
            ))}
          </div>

          <CanvasEdgeLayer
            isWarm={isWarm}
            renderedEdges={renderedEdges}
            selectedEdgeId={null}
            liveWireGeometry={null}
            activeEvidenceFilter={evidenceFilter}
            onSelectEdge={NO_OP_STRING}
          />
        </div>

        {/* Off-Screen Directional Badges (Read-Only) */}
        {offScreenClusters.map((cluster) => {
          let posClass = "";
          if (cluster.direction === "nw") posClass = "top-3 left-3";
          else if (cluster.direction === "n") posClass = "top-3 left-1/2 -translate-x-1/2";
          else if (cluster.direction === "ne") posClass = "top-3 right-3";
          else if (cluster.direction === "w") posClass = "top-1/2 -translate-y-1/2 left-3";
          else if (cluster.direction === "e") posClass = "top-1/2 -translate-y-1/2 right-3";
          else if (cluster.direction === "sw") posClass = "bottom-3 left-3";
          else if (cluster.direction === "s") posClass = "bottom-3 left-1/2 -translate-x-1/2";
          else if (cluster.direction === "se") posClass = "bottom-14 right-3";
          return (
            <button
              key={`ro-offscreen-${cluster.direction}`}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => handleFocusCluster(cluster)}
              aria-label={`${cluster.count} node di luar layar (${cluster.arrow})`}
              className={`pointer-events-auto absolute ${posClass} z-30 px-2.5 py-1 rounded-full border text-[11px] font-mono font-semibold shadow-lg flex items-center gap-1.5 transition hover:scale-105 ${
                isWarm
                  ? "bg-[#FCFBF7]/94 border-[#D8D1C2] text-[#1D1B18] hover:border-[#1E7B85]"
                  : "bg-[#111622]/94 border-[#253349] text-slate-100 hover:border-[#2DD4BF]"
              }`}
            >
              <span
                className={`${isWarm ? "text-[#0D7680]" : "text-[#2DD4BF]"} font-bold`}
                aria-hidden="true"
              >
                {cluster.arrow}
              </span>
              <span className="tnum">
                {cluster.count} <span className="hidden sm:inline font-sans font-medium">node di luar layar</span>
              </span>
            </button>
          );
        })}

        <CanvasLedgerOverlay
          isOpen={isLedgerOpen}
          isWarm={isWarm}
          boardTitle={snapshot.title}
          ledger={ledgerSummary}
          quotes={quotes}
          macroTickers={macroTickers}
          activeStatusFilter={evidenceFilter}
          onChangeStatusFilter={setEvidenceFilter}
          activeTickerFilter={ledgerTickerFilter}
          onChangeTickerFilter={setLedgerTickerFilter}
          readOnly={true}
          onFocusNodeOnCanvas={(node) => {
            setIsLedgerOpen(false);
            handleFocusNode(node);
          }}
          onOpenTickerInTerminal={handleOpenTickerInTerminal}
          onClose={() => setIsLedgerOpen(false)}
        />

        {/* Status Notice Toast */}
        {copiedNotice && (
          <div
            className={`absolute top-4 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-[6px] border shadow-lg text-xs font-medium ${
              isWarm
                ? "bg-[#FCFBF7] border-[#1E7B85] text-[#115E59]"
                : "bg-[#111622] border-[#2DD4BF]/50 text-[#2DD4BF]"
            }`}
          >
            {copiedNotice}
          </div>
        )}

        {/* Bottom-Right Zoom & Fit All Bar */}
        <div
          className={`absolute bottom-3 right-3 z-40 flex items-center gap-1 px-2 py-1 rounded-[8px] border shadow-lg backdrop-blur-md text-xs font-mono tnum ${
            isWarm
              ? "bg-[#FCFBF7]/92 border-[#D8D1C2] text-[#1D1B18]"
              : "bg-[#111622]/92 border-[#233044] text-slate-200"
          }`}
        >
          <button
            type="button"
            onClick={() => handleStepZoom(0.85)}
            aria-label="Perkecil zoom"
            className={`p-1 rounded transition ${
              isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#1B2538]"
            }`}
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewport((prev) => ({ ...prev, zoom: 1 }))}
            title="Reset zoom ke 100%"
            className="px-1.5 py-0.5 rounded hover:opacity-80"
          >
            {Math.round(viewport.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => handleStepZoom(1.15)}
            aria-label="Perbesar zoom"
            className={`p-1 rounded transition ${
              isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#1B2538]"
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <div className={`mx-1 h-4 w-px ${isWarm ? "bg-[#D8D1C2]" : "bg-[#233044]"}`} />
          <button
            type="button"
            onClick={handleFitAll}
            title="Sesuaikan seluruh kartu ke layar"
            aria-label="Sesuaikan semua kartu ke layar"
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-sans text-[11px] font-medium transition ${
              isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#1B2538]"
            }`}
          >
            <Maximize2 className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
