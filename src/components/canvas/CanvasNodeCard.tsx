"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Newspaper,
  Play,
  StickyNote,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Video,
  X,
} from "lucide-react";
import { STOCKS_DATA } from "@/data/stocksData";
import {
  createEpistemicMeta,
  nextCanvasEvidenceStatus,
  toDefaultEvidenceTier,
} from "@/lib/epistemic";
import { formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import {
  getCachedCanvasStockHistory,
  setCachedCanvasStockHistory,
} from "@/lib/canvas-export";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  type MarketHistoryPoint,
  type MarketProvider,
  type MarketQuote,
} from "@/lib/market-data";
import type { MarketTickerItem } from "@/types/market";
import {
  buildMiniSparklineGeometry,
  COLLAPSED_ZONE_HEIGHT,
  evaluateStockThesisLevels,
  inferNodeEvidenceStatus,
  resolveNodeEpistemic,
  type CanvasNewsNode,
  type CanvasNode,
  type CanvasNoteTone,
  type CanvasStockRange,
  type CanvasTheme,
  type CanvasZoneTone,
} from "@/lib/research-canvas";
import { EVIDENCE_UI_META } from "./canvasConstants";

interface CanvasNodeCardProps {
  node: CanvasNode;
  boardTheme: CanvasTheme;
  provider: MarketProvider;
  quotes: Record<string, MarketQuote>;
  macroTickers?: readonly MarketTickerItem[];
  isSelected: boolean;
  isDragging: boolean;
  isConnectSource: boolean;
  isConnectMode: boolean;
  isDimmed?: boolean;
  readOnly?: boolean;
  collapsedChildCount?: number;
  dragTilt?: { rx: number; ry: number };
  onSelect: (nodeId: string, e?: React.MouseEvent<HTMLDivElement>) => void;
  onCardPointerDown: (nodeId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onPinPointerDown: (nodeId: string, e: React.PointerEvent<HTMLButtonElement>) => void;
  onPinClick: (nodeId: string, e: React.MouseEvent<HTMLButtonElement>) => void;
  onResizeZonePointerDown?: (nodeId: string, e: React.PointerEvent<HTMLButtonElement>) => void;
  onUpdateNode: (nodeId: string, patch: Partial<CanvasNode>) => void;
  onDeleteNode: (nodeId: string) => void;
  onOpenTickerInTerminal?: (ticker: string) => void;
  onOpenNewsReader?: (node: CanvasNewsNode) => void;
}

function MiniStockSparkline({
  ticker,
  range,
  provider,
  isWarm,
  thesisTargetPrice,
  invalidationPrice,
}: {
  ticker: string;
  range: CanvasStockRange;
  provider: MarketProvider;
  isWarm: boolean;
  thesisTargetPrice?: number;
  invalidationPrice?: number;
}) {
  const cacheKey = `${provider}:${ticker}:${range}`;
  const [fetchState, setFetchState] = useState<{
    key: string;
    points: MarketHistoryPoint[];
    failed: boolean;
  }>(() => {
    const cached = getCachedCanvasStockHistory(provider, ticker, range);
    if (cached) return { key: cacheKey, points: cached, failed: false };
    return {
      key: cacheKey,
      points: provider === "illustrative" ? getIllustrativeHistoryPoints(ticker, range) : [],
      failed: false,
    };
  });

  useEffect(() => {
    const cached = getCachedCanvasStockHistory(provider, ticker, range);
    if (cached || provider !== "yahoo") {
      return;
    }
    let cancelled = false;
    getHistory(ticker, range)
      .then((res) => {
        if (cancelled) return;
        if (res.points.length > 1) {
          setCachedCanvasStockHistory(provider, ticker, range, res.points);
          setFetchState({ key: cacheKey, points: res.points, failed: false });
        } else {
          setFetchState({ key: cacheKey, points: [], failed: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchState({ key: cacheKey, points: [], failed: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, provider, ticker, range]);

  const effectivePoints = useMemo(() => {
    const cached = getCachedCanvasStockHistory(provider, ticker, range);
    if (cached && cached.length > 1) return cached;
    if (fetchState.key === cacheKey && fetchState.points.length > 1) return fetchState.points;
    if (provider !== "yahoo") return getIllustrativeHistoryPoints(ticker, range);
    return [];
  }, [cacheKey, fetchState, provider, ticker, range]);

  const isFailed =
    provider === "yahoo" && fetchState.key === cacheKey && fetchState.failed && effectivePoints.length < 2;

  const spark = useMemo(
    () =>
      buildMiniSparklineGeometry({
        points: effectivePoints,
        thesisTargetPrice,
        invalidationPrice,
      }),
    [effectivePoints, thesisTargetPrice, invalidationPrice]
  );

  if (!spark) {
    return (
      <div
        className={`h-[70px] flex items-center justify-center text-[10px] font-mono rounded-[2px] border ${
          isWarm
            ? "bg-[#EFECE4] border-[#DDD8CC] text-[#7A7E86]"
            : "bg-[#080B11] border-[#1A2130] text-slate-500"
        }`}
      >
        {isFailed ? `Grafik ${ticker} belum tersedia` : `Memuat grafik ${ticker}...`}
      </div>
    );
  }

  const strokeColor = spark.isUp
    ? isWarm
      ? "#0D6343"
      : "#22C55E"
    : isWarm
    ? "#990F3D"
    : "#EF4444";
  const gradId = `spark-${ticker}-${range}-${isWarm ? "w" : "d"}`;

  return (
    <div
      className={`relative rounded-[2px] border px-1.5 pt-1 pb-0.5 ${
        isWarm ? "bg-[#F7F5EE] border-[#DFDAD0]" : "bg-[#080B11] border-[#1A2130]"
      }`}
    >
      <div className="flex items-center justify-between text-[9.5px] font-mono tnum mb-0.5 px-0.5">
        <span className={isWarm ? "text-[#676E7E]" : "text-slate-500"}>
          {range} ({formatRupiah(spark.min)} – {formatRupiah(spark.max)})
        </span>
        <span
          className={`font-semibold ${
            spark.isUp
              ? isWarm
                ? "text-[#0D6343]"
                : "text-[#22C55E]"
              : isWarm
              ? "text-[#990F3D]"
              : "text-[#EF4444]"
          }`}
        >
          {formatPersen(spark.pctChange, 1, true)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${spark.w} ${spark.h}`}
        className="w-full h-[64px] block overflow-visible"
        aria-label={`Mini chart ${ticker} ${range}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity={isWarm ? 0.2 : 0.24} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={spark.areaPath} fill={`url(#${gradId})`} />
        {spark.targetLine && (
          <g aria-label="Garis target harga tesis">
            <line
              x1={0}
              y1={spark.targetLine.y}
              x2={spark.w}
              y2={spark.targetLine.y}
              stroke={isWarm ? "#0D6343" : "#22C55E"}
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeOpacity="0.9"
            />
            <text
              x={spark.w - 2}
              y={Math.max(8, spark.targetLine.y - 2)}
              textAnchor="end"
              fontSize="7.5"
              fontFamily="ui-monospace, monospace"
              fontWeight="700"
              fill={isWarm ? "#0D6343" : "#4ADE80"}
            >
              {spark.targetLine.clampedHigh ? "↑T" : spark.targetLine.clampedLow ? "↓T" : "T"}
            </text>
          </g>
        )}
        {spark.invalidationLine && (
          <g aria-label="Garis invalidasi tesis">
            <line
              x1={0}
              y1={spark.invalidationLine.y}
              x2={spark.w}
              y2={spark.invalidationLine.y}
              stroke={isWarm ? "#990F3D" : "#EF4444"}
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeOpacity="0.9"
            />
            <text
              x={2}
              y={Math.min(spark.h - 2, spark.invalidationLine.y + 8)}
              textAnchor="start"
              fontSize="7.5"
              fontFamily="ui-monospace, monospace"
              fontWeight="700"
              fill={isWarm ? "#990F3D" : "#FCA5A5"}
            >
              {spark.invalidationLine.clampedLow
                ? "↓INV"
                : spark.invalidationLine.clampedHigh
                ? "↑INV"
                : "INV"}
            </text>
          </g>
        )}
        <path
          d={spark.linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle
          cx={spark.lastPt.x}
          cy={spark.lastPt.y}
          r="2.6"
          fill={strokeColor}
        />
      </svg>
    </div>
  );
}

function ThesisPriceMiniInput({
  id,
  label,
  value,
  placeholder,
  accentClass,
  isWarm,
  onCommit,
}: {
  id: string;
  label: string;
  value?: number;
  placeholder: string;
  accentClass: string;
  isWarm: boolean;
  onCommit: (next: number | undefined) => void;
}) {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const displayValue = isFocused ? draft : value !== undefined ? String(value) : "";

  return (
    <label
      htmlFor={id}
      className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border text-[10px] font-mono tnum ${
        isWarm
          ? "bg-[#F4F3EE] border-[#DFDAD0] text-[#1D1F23]"
          : "bg-[#080B11] border-[#1B2230] text-slate-200"
      }`}
    >
      <span className={`font-bold shrink-0 ${accentClass}`}>{label}</span>
      <input
        id={id}
        name={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={10000000}
        step={1}
        value={displayValue}
        placeholder={placeholder}
        onFocus={() => {
          setIsFocused(true);
          setDraft(value !== undefined ? String(value) : "");
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw.trim() === "") {
            onCommit(undefined);
            return;
          }
          const num = Number(raw);
          if (Number.isFinite(num) && num >= 1 && num <= 10_000_000) {
            onCommit(Math.round(num));
          }
        }}
        onBlur={() => {
          setIsFocused(false);
          const trimmed = draft.trim();
          if (!trimmed) {
            onCommit(undefined);
            return;
          }
          const num = Number(trimmed);
          if (Number.isFinite(num) && num >= 1 && num <= 10_000_000) {
            onCommit(Math.round(num));
          }
        }}
        className="w-full min-w-0 bg-transparent text-right font-mono tnum focus:outline-none placeholder:opacity-45"
      />
    </label>
  );
}

const NOTE_TONE_STYLES: Record<
  CanvasTheme,
  Record<CanvasNoteTone, { card: string; header: string; dot: string }>
> = {
  obsidian: {
    slate: {
      card: "bg-[#111622] border-[#242F42] text-slate-100",
      header: "border-[#1E2738] text-slate-300",
      dot: "bg-slate-400",
    },
    ivory: {
      card: "bg-[#191713] border-[#3F382A] text-[#F5EFE0]",
      header: "border-[#312B20] text-[#E6D5A9]",
      dot: "bg-[#E6D5A9]",
    },
    emerald: {
      card: "bg-[#0D1A18] border-[#1D4B43] text-[#DCFCE7]",
      header: "border-[#163A34] text-[#4ADE80]",
      dot: "bg-[#22C55E]",
    },
    crimson: {
      card: "bg-[#1B1115] border-[#4C1D2A] text-[#FFE4E6]",
      header: "border-[#3A1620] text-[#FDA4AF]",
      dot: "bg-[#EF4444]",
    },
  },
  warm: {
    slate: {
      card: "bg-[#FBFBFA] border-[#D5D2C9] text-[#1D1F23]",
      header: "border-[#E6E3DA] text-[#4E5563]",
      dot: "bg-slate-500",
    },
    ivory: {
      card: "bg-[#FFFBEB] border-[#E7D8A5] text-[#292524]",
      header: "border-[#EFE3BC] text-[#854D0E]",
      dot: "bg-[#D97706]",
    },
    emerald: {
      card: "bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]",
      header: "border-[#DCFCE7] text-[#0D6343]",
      dot: "bg-[#0D6343]",
    },
    crimson: {
      card: "bg-[#FFF1F2] border-[#FECDD3] text-[#4C0519]",
      header: "border-[#FFE4E6] text-[#990F3D]",
      dot: "bg-[#990F3D]",
    },
  },
};

const ZONE_TONE_STYLES: Record<
  CanvasTheme,
  Record<CanvasZoneTone, { border: string; bg: string; label: string }>
> = {
  obsidian: {
    teal: {
      border: "border-[#2DD4BF]/35",
      bg: "bg-[#1E7B85]/[0.05]",
      label: "text-[#2DD4BF] bg-[#0D131C]/95 border-[#2DD4BF]/35",
    },
    amber: {
      border: "border-[#F59E0B]/35",
      bg: "bg-[#F59E0B]/[0.04]",
      label: "text-[#FBBF24] bg-[#14110B]/95 border-[#F59E0B]/35",
    },
    crimson: {
      border: "border-[#EF4444]/35",
      bg: "bg-[#EF4444]/[0.04]",
      label: "text-[#F87171] bg-[#160D10]/95 border-[#EF4444]/35",
    },
  },
  warm: {
    teal: {
      border: "border-[#1E7B85]/45",
      bg: "bg-[#1E7B85]/[0.04]",
      label: "text-[#0D7680] bg-[#FBFBFA]/95 border-[#1E7B85]/40",
    },
    amber: {
      border: "border-[#D97706]/45",
      bg: "bg-[#D97706]/[0.04]",
      label: "text-[#B45309] bg-[#FBFBFA]/95 border-[#D97706]/40",
    },
    crimson: {
      border: "border-[#990F3D]/45",
      bg: "bg-[#990F3D]/[0.04]",
      label: "text-[#990F3D] bg-[#FBFBFA]/95 border-[#990F3D]/40",
    },
  },
};

const CanvasNodeCardInner: React.FC<CanvasNodeCardProps> = ({
  node,
  boardTheme,
  provider,
  quotes,
  macroTickers = [],
  isSelected,
  isDragging,
  isConnectSource,
  isConnectMode,
  isDimmed = false,
  readOnly = false,
  collapsedChildCount = 0,
  dragTilt,
  onSelect,
  onCardPointerDown,
  onPinPointerDown,
  onPinClick,
  onResizeZonePointerDown,
  onUpdateNode,
  onDeleteNode,
  onOpenTickerInTerminal,
  onOpenNewsReader,
}) => {
  const isWarm = boardTheme === "warm";
  const [failedThumbUrl, setFailedThumbUrl] = useState<string | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);

  // 1. ZONE FRAME NODE (Latar pengelompokan anti-spaghetti ala Heptabase)
  if (node.type === "zone") {
    const zStyle = ZONE_TONE_STYLES[boardTheme][node.tone];
    const isCollapsed = Boolean(node.collapsed);
    return (
      <div
        data-node-id={node.id}
        data-zone-collapsed={isCollapsed ? "true" : "false"}
        style={{
          left: node.x,
          top: node.y,
          width: node.width,
          height: isCollapsed ? COLLAPSED_ZONE_HEIGHT : node.height,
          zIndex: 0,
        }}
        className={`absolute rounded-[6px] border border-dashed pointer-events-none transition-colors ${zStyle.border} ${zStyle.bg} ${
          isCollapsed ? "flex items-center px-2.5" : ""
        } ${isSelected ? "ring-1 ring-[#2DD4BF]/60" : ""}`}
      >
        {/* Header Bar */}
        <div
          onPointerDown={readOnly ? undefined : (e) => onCardPointerDown(node.id, e)}
          onClick={readOnly ? undefined : (e) => onSelect(node.id, e)}
          className={`pointer-events-auto touch-none inline-flex items-center gap-2 px-2.5 py-1.5 sm:py-1 rounded-[3px] border text-[11px] font-mono uppercase tracking-wider ${
            isCollapsed ? "w-full justify-between" : "-mt-4 sm:-mt-3.5 ml-3"
          } ${readOnly ? "cursor-default" : "cursor-grab active:cursor-grabbing"} ${zStyle.label}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {readOnly ? (
              <span className="font-semibold truncate max-w-[260px]">{node.title}</span>
            ) : (
              <input
                id={`zone-title-${node.id}`}
                name={`zone-title-${node.id}`}
                type="text"
                aria-label="Judul zona investigasi"
                value={node.title}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdateNode(node.id, { title: e.target.value })}
                className="bg-transparent focus:outline-none w-44 sm:w-64 font-semibold truncate"
              />
            )}
            {isCollapsed && (
              <span
                className={`px-1.5 py-0.5 rounded-[2px] border text-[9.5px] font-mono normal-case tracking-normal shrink-0 tnum ${
                  isWarm
                    ? "bg-[#EFECE3] border-[#D8D1C2] text-[#4D473E]"
                    : "bg-[#111622] border-[#253349] text-slate-300"
                }`}
              >
                {collapsedChildCount} kartu terlipat
              </span>
            )}
          </div>

          {!readOnly && (
            <div
              className="flex items-center gap-1 pl-1 border-l border-current/20 shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label={isCollapsed ? "Buka Zona" : "Lipat Zona"}
                title={
                  isCollapsed
                    ? `Buka zona & tampilkan ${collapsedChildCount} kartu`
                    : "Lipat zona untuk merapikan papan"
                }
                onClick={() => onUpdateNode(node.id, { collapsed: !isCollapsed })}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono normal-case tracking-normal opacity-85 hover:opacity-100 hover:bg-current/10 transition"
              >
                {isCollapsed ? (
                  <>
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                    <span>Buka</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3 h-3" aria-hidden="true" />
                    <span>Lipat</span>
                  </>
                )}
              </button>
              {(["teal", "amber", "crimson"] as const).map((tone) => (
                <button
                  key={tone}
                  type="button"
                  aria-label={`Warna zona ${tone}`}
                  onClick={() => onUpdateNode(node.id, { tone })}
                  className={`w-2.5 h-2.5 rounded-full transition-transform ${
                    tone === "teal"
                      ? "bg-[#2DD4BF]"
                      : tone === "amber"
                      ? "bg-[#F59E0B]"
                      : "bg-[#EF4444]"
                  } ${node.tone === tone ? "scale-125 ring-1 ring-white/70" : "opacity-55 hover:opacity-100"}`}
                />
              ))}
              <button
                type="button"
                aria-label="Hapus zona"
                onClick={() => onDeleteNode(node.id)}
                className="ml-1 min-w-[30px] min-h-[30px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center opacity-70 hover:opacity-100 hover:text-[#EF4444] transition"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Handle Resize pojok kanan bawah */}
        {!readOnly && !isCollapsed && onResizeZonePointerDown && (
          <button
            type="button"
            aria-label="Ubah ukuran zona"
            title="Tarik untuk mengubah ukuran zona"
            onPointerDown={(e) => onResizeZonePointerDown(node.id, e)}
            className={`pointer-events-auto touch-none absolute bottom-0 right-0 w-10 h-10 sm:w-7 sm:h-7 cursor-nwse-resize flex items-end justify-end p-2 sm:p-1.5 opacity-75 hover:opacity-100 ${
              isWarm ? "text-[#5A6068]" : "text-slate-400"
            }`}
          >
            <span className="block w-2.5 h-2.5 border-r-2 border-b-2 border-current" />
          </button>
        )}
      </div>
    );
  }

  // 2.5D Elevation & Velocity Tilt hanya aktif saat di-drag; kembali datar 0deg saat diam
  const rx = isDragging && dragTilt ? dragTilt.rx : 0;
  const ry = isDragging && dragTilt ? dragTilt.ry : 0;
  const cardTransform = isDragging
    ? `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(1.025)`
    : "perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)";

  const elevationClass = isDragging
    ? isWarm
      ? "shadow-[0_22px_40px_rgba(29,31,35,0.22)]"
      : "shadow-[0_24px_48px_rgba(0,0,0,0.68)]"
    : isWarm
    ? "shadow-[0_4px_14px_rgba(29,31,35,0.09)] hover:shadow-[0_8px_22px_rgba(29,31,35,0.14)]"
    : "shadow-[0_6px_18px_rgba(0,0,0,0.42)] hover:shadow-[0_10px_26px_rgba(0,0,0,0.55)]";

  const selectionRing = isConnectSource
    ? "ring-2 ring-[#EF4444]"
    : isSelected
    ? isWarm
      ? "ring-2 ring-[#1E7B85]"
      : "ring-1 ring-[#2DD4BF]"
    : "";

  const evidenceStatus = inferNodeEvidenceStatus(node);
  const evidenceUi = EVIDENCE_UI_META[evidenceStatus];
  const nodeEpistemic = resolveNodeEpistemic(node);

  const handleCycleEvidenceStatus = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (readOnly) return;
    const nextStatus = nextCanvasEvidenceStatus(evidenceStatus);
    onUpdateNode(node.id, {
      evidenceStatus: nextStatus,
      epistemic: createEpistemicMeta({
        tier: toDefaultEvidenceTier(nextStatus),
        asOf: new Date().toISOString(),
        sourceLabel: nodeEpistemic.sourceLabel,
        methodNote: `Status bukti diatur manual ke ${EVIDENCE_UI_META[nextStatus].label}`,
      }),
    });
  };

  const evidenceBorderStyle =
    evidenceStatus === "target"
      ? "border-dashed border-[1.5px]"
      : "border-solid";

  const claimHatchGradient = isWarm
    ? "repeating-linear-gradient(-45deg, rgba(217,119,6,0.22), rgba(217,119,6,0.22) 4px, transparent 4px, transparent 8px)"
    : "repeating-linear-gradient(-45deg, rgba(245,158,11,0.26), rgba(245,158,11,0.26) 4px, transparent 4px, transparent 8px)";

  const pinColorStyle =
    isConnectSource || isConnectMode
      ? "bg-[radial-gradient(circle_at_30%_30%,#FF6B6B,#990F3D)] ring-2 ring-[#EF4444]/40 scale-110"
      : node.type === "stock"
      ? "bg-[radial-gradient(circle_at_30%_30%,#5EEAD4,#0D7680)]"
      : "bg-[radial-gradient(circle_at_30%_30%,#F87171,#991B1B)]";

  return (
    <div
      data-node-id={node.id}
      data-evidence-status={evidenceStatus}
      onPointerDown={readOnly ? undefined : (e) => onCardPointerDown(node.id, e)}
      onClick={
        readOnly
          ? undefined
          : (e) => {
              e.stopPropagation();
              onSelect(node.id, e);
            }
      }
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        zIndex: isDragging ? 450 : node.zIndex,
        transform: cardTransform,
        transition: isDragging
          ? "box-shadow 160ms ease, opacity 180ms ease"
          : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease, opacity 180ms ease",
      }}
      className={`group/card absolute touch-none select-none rounded-[4px] border ${evidenceBorderStyle} ${
        isDimmed ? "opacity-25 saturate-50" : "opacity-100"
      } ${
        readOnly ? "cursor-default" : "cursor-grab active:cursor-grabbing"
      } ${elevationClass} ${selectionRing} ${
        node.type === "note"
          ? NOTE_TONE_STYLES[boardTheme][node.tone].card
          : isWarm
          ? "bg-[#FBFBFA] border-[#D5D2C9] text-[#1D1F23]"
          : "bg-[#0D1118] border-[#1F293B] text-slate-100"
      }`}
    >
      {/* Evidence Encoding Top Strip (Solid = Terverifikasi, Hatch //// = Klaim, Dashed = Target) */}
      {evidenceStatus === "claim" && (
        <div
          aria-hidden="true"
          className="h-[6px] w-full rounded-t-[3px] pointer-events-none"
          style={{ backgroundImage: claimHatchGradient }}
        />
      )}
      {evidenceStatus === "verified" && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full rounded-t-[3px] pointer-events-none"
          style={{
            backgroundColor: isWarm
              ? evidenceUi.accentColorWarm
              : evidenceUi.accentColorDark,
            opacity: 0.72,
          }}
        />
      )}

      {/* Compact Evidence Status Pill (Top-Left, non-blocking for push-pin & top-right actions) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="px-3 pt-2 pb-0 pr-12 flex items-center justify-between gap-1.5"
      >
        {readOnly ? (
          <span
            title={`${evidenceUi.label} — ${nodeEpistemic.sourceLabel}`}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[9.5px] font-mono font-semibold ${
              isWarm ? evidenceUi.pillWarm : evidenceUi.pillDark
            }`}
          >
            <span aria-hidden="true">{evidenceUi.symbol}</span>
            <span>{evidenceUi.label}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={handleCycleEvidenceStatus}
            title={`Status bukti: ${evidenceUi.label} (${evidenceUi.hint}). Klik untuk ubah status.`}
            aria-label={`Status bukti ${evidenceUi.label}, klik untuk ganti`}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[9.5px] font-mono font-semibold transition hover:brightness-110 ${
              isWarm ? evidenceUi.pillWarm : evidenceUi.pillDark
            }`}
          >
            <span aria-hidden="true">{evidenceUi.symbol}</span>
            <span>{evidenceUi.label}</span>
          </button>
        )}
      </div>
      {/* Push-Pin 3D Top-Center — area sentuh 36x36px dengan pin visual 20x20px */}
      {readOnly ? (
        <div
          aria-hidden="true"
          className="absolute -top-[18px] left-1/2 -translate-x-1/2 z-30 w-9 h-9 flex items-center justify-center pointer-events-none"
        >
          <span
            className={`w-5 h-5 rounded-full shadow-[0_3px_6px_rgba(0,0,0,0.45),inset_-1px_-1px_2px_rgba(0,0,0,0.5)] flex items-center justify-center ${pinColorStyle}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white/70 -translate-x-0.5 -translate-y-0.5" />
          </span>
        </div>
      ) : (
        <button
          type="button"
          data-pin-node-id={node.id}
          aria-label={`Pin penghubung tali untuk ${
            node.type === "stock"
              ? node.ticker
              : node.type === "macro"
              ? node.symbol
              : node.title
          }`}
          title="Tarik dari pin ini ke kartu lain untuk menyambungkan benang merah"
          onPointerDown={(e) => onPinPointerDown(node.id, e)}
          onClick={(e) => onPinClick(node.id, e)}
          className="group/pin touch-none absolute -top-[22px] sm:-top-[18px] left-1/2 -translate-x-1/2 z-30 w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center cursor-crosshair focus-visible:outline-none"
        >
          <span
            className={`w-5 h-5 rounded-full shadow-[0_3px_6px_rgba(0,0,0,0.45),inset_-1px_-1px_2px_rgba(0,0,0,0.5)] transition-transform group-hover/pin:scale-125 group-focus-visible/pin:ring-2 group-focus-visible/pin:ring-[#1E7B85] flex items-center justify-center ${pinColorStyle}`}
          >
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-white/70 -translate-x-0.5 -translate-y-0.5"
            />
          </span>
        </button>
      )}

      {/* Mini Quick Actions di Pojok Kanan Atas (tetap terjangkau di touch mobile, hover di desktop) */}
      {!readOnly && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-1 right-1 z-20 flex items-center gap-0.5 transition-opacity ${
            isSelected ? "opacity-100" : "opacity-90 sm:opacity-0 sm:group-hover/card:opacity-100"
          }`}
        >
          <button
            type="button"
            onClick={(e) => onPinClick(node.id, e)}
            title="Hubungkan benang ke kartu lain"
            aria-label="Hubungkan benang"
            className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 sm:p-1 rounded-[3px] transition ${
              isConnectSource
                ? "bg-[#DC2626] text-white"
                : isWarm
                ? "hover:bg-[#E9E6DE] text-[#5A6068] hover:text-[#990F3D]"
                : "hover:bg-[#1A2233] text-slate-400 hover:text-[#F87171]"
            }`}
          >
            <Link2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteNode(node.id);
            }}
            title="Hapus kartu dari kanvas"
            aria-label="Hapus kartu"
            className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 sm:p-1 rounded-[3px] transition ${
              isWarm
                ? "hover:bg-[#FEE2E2] text-[#5A6068] hover:text-[#990F3D]"
                : "hover:bg-red-950/60 text-slate-400 hover:text-red-400"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>
        </div>
      )}

      {/* KONTEN 1: KARTU KLIPING BERITA */}
      {node.type === "news" && (
        <div className="p-3 pt-2 space-y-2">
          <div className="flex items-center justify-between gap-2 pr-10 text-[10px] font-mono">
            <span
              className={`inline-flex items-center gap-1 font-semibold truncate ${
                isWarm ? "text-[#990F3D]" : "text-[#F87171]"
              }`}
            >
              <Newspaper
                className={`w-3 h-3 shrink-0 ${isWarm ? "text-[#990F3D]" : "text-[#F87171]"}`}
                aria-hidden="true"
              />
              <span className={`truncate ${isWarm ? "text-[#990F3D]" : "text-[#F87171]"}`}>
                {node.publisher}
              </span>
            </span>
            <span className={isWarm ? "text-[#676E7E] shrink-0" : "text-slate-500 shrink-0"}>
              {node.publishedWib}
            </span>
          </div>

          {/* Thumbnail Editorial Opsional (sembunyi rapi jika kosong / gagal muat) */}
          {node.imageUrl && failedThumbUrl !== node.imageUrl && (
            <div
              className={`relative w-full h-[108px] rounded-[3px] overflow-hidden border ${
                isWarm ? "border-[#E3DFD5] bg-[#EFECE4]" : "border-[#1C2536] bg-[#080B11]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={node.imageUrl}
                alt={node.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setFailedThumbUrl(node.imageUrl ?? null)}
                className="w-full h-full object-cover pointer-events-none select-none"
              />
            </div>
          )}

          <h4 className="font-serif font-bold text-[14px] leading-snug line-clamp-3">
            {node.title}
          </h4>

          {node.summary && (
            <p
              className={`text-[11.5px] leading-relaxed line-clamp-3 ${
                isWarm ? "text-[#4E5563]" : "text-slate-400"
              }`}
            >
              {node.summary}
            </p>
          )}

          <div
            className={`pt-2 border-t flex flex-wrap items-center justify-between gap-1.5 text-[10px] ${
              isWarm ? "border-[#E6E3DA]" : "border-[#1A2130]"
            }`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`px-1.5 py-0.5 rounded-[2px] font-mono font-semibold ${
                  node.sentiment === "BULLISH"
                    ? isWarm
                      ? "bg-[#DCFCE7] text-[#0D6343]"
                      : "bg-[#22C55E]/15 text-[#4ADE80]"
                    : node.sentiment === "BEARISH"
                    ? isWarm
                      ? "bg-[#FFE4E6] text-[#990F3D]"
                      : "bg-[#EF4444]/15 text-[#F87171]"
                    : isWarm
                    ? "bg-[#EFECE4] text-[#5A6068]"
                    : "bg-[#161D2A] text-slate-400"
                }`}
              >
                {node.sentiment === "BULLISH"
                  ? "Positif"
                  : node.sentiment === "BEARISH"
                  ? "Negatif"
                  : "Netral"}
              </span>
              {node.tickers.slice(0, 3).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onOpenTickerInTerminal?.(t)}
                  className={`px-1.5 py-0.5 rounded-[2px] font-mono font-semibold border transition ${
                    isWarm
                      ? "bg-[#F4F3EE] border-[#D5D2C9] text-[#1D1F23] hover:border-[#1E7B85]"
                      : "bg-[#131924] border-[#253145] text-[#2DD4BF] hover:border-[#2DD4BF]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {onOpenNewsReader && (
                <button
                  type="button"
                  onClick={() => onOpenNewsReader(node)}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] font-mono font-semibold transition ${
                    isWarm
                      ? "bg-[#1E7B85]/12 text-[#0D7680] hover:bg-[#1E7B85] hover:text-white"
                      : "bg-[#1E7B85]/20 text-[#2DD4BF] hover:bg-[#1E7B85] hover:text-white"
                  }`}
                >
                  <BookOpen className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Baca</span>
                </button>
              )}
              {node.link && (
                <a
                  href={node.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka tautan artikel asli di tab baru"
                  aria-label="Buka artikel asli di tab baru"
                  className={`inline-flex items-center gap-0.5 font-mono transition ${
                    isWarm
                      ? "text-[#676E7E] hover:text-[#1E7B85]"
                      : "text-slate-400 hover:text-[#2DD4BF]"
                  }`}
                >
                  {!onOpenNewsReader && <span>Baca</span>}
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* KONTEN 2: KARTU CHART SAHAM BEI LIVE */}
      {node.type === "stock" && (() => {
        const q = quotes[node.ticker];
        const curated = STOCKS_DATA.find((s) => s.ticker === node.ticker);
        const price = q && q.price > 0 ? q.price : curated?.currentPrice ?? 0;
        const changePct = q?.changePercent ?? curated?.change1D ?? 0;
        const pe = q?.peRatio && q.peRatio > 0 ? q.peRatio : curated?.peRatio ?? 0;
        const div =
          q?.dividendYield !== undefined && q.dividendYield >= 0
            ? q.dividendYield
            : curated?.dividendYield ?? 0;
        const isUp = changePct >= 0;
        const thesisEval = evaluateStockThesisLevels(
          price,
          node.thesisTargetPrice,
          node.invalidationPrice
        );

        return (
          <div className="p-3 pt-2 space-y-2">
            <div className="flex items-start justify-between gap-2 pr-10">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-sm tracking-tight">
                    {node.ticker}
                  </span>
                  <span
                    className={`text-[9.5px] px-1 py-0 rounded-[2px] border truncate ${
                      isWarm
                        ? "bg-[#F4F3EE] border-[#DFDAD0] text-[#5A6068]"
                        : "bg-[#131924] border-[#1F293B] text-slate-400"
                    }`}
                  >
                    {q?.sector || node.sector}
                  </span>
                </div>
                <p
                  className={`text-[10.5px] truncate ${
                    isWarm ? "text-[#5A6068]" : "text-slate-400"
                  }`}
                >
                  {q?.name || node.name}
                </p>
              </div>

              <div className="text-right font-mono tnum shrink-0">
                <div className="text-xs font-bold">
                  {price > 0 ? formatRupiah(price) : "-"}
                </div>
                <div
                  className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${
                    isUp
                      ? isWarm
                        ? "text-[#0D6343]"
                        : "text-[#22C55E]"
                      : isWarm
                      ? "text-[#990F3D]"
                      : "text-[#EF4444]"
                  }`}
                >
                  {isUp ? (
                    <TrendingUp className="w-2.5 h-2.5" />
                  ) : (
                    <TrendingDown className="w-2.5 h-2.5" />
                  )}
                  <span>{formatPersen(changePct, 1, true)}</span>
                </div>
              </div>
            </div>

            {thesisEval.badgeLabel && (
              <div
                className={`px-2 py-0.5 rounded-[3px] border text-[10px] font-mono font-semibold flex items-center justify-between gap-1.5 tnum ${
                  thesisEval.status === "target_hit"
                    ? isWarm
                      ? "bg-[#ECFDF5] border-[#0D6343]/40 text-[#0D6343]"
                      : "bg-[#0B241E] border-[#22C55E]/40 text-[#4ADE80]"
                    : thesisEval.status === "invalidated"
                    ? isWarm
                      ? "bg-[#FFF1F2] border-[#990F3D]/45 text-[#990F3D]"
                      : "bg-[#2A0E16] border-[#FB7185]/45 text-[#FDA4AF]"
                    : isWarm
                    ? "bg-[#FFFBEB] border-[#D97706]/45 text-[#92400E]"
                    : "bg-[#261B0A] border-[#F59E0B]/45 text-[#FCD34D]"
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  {thesisEval.status === "target_hit" ? (
                    <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{thesisEval.badgeLabel}</span>
                </span>
                {thesisEval.status === "target_hit" && thesisEval.targetPrice && (
                  <span>≥ {formatRupiah(thesisEval.targetPrice)}</span>
                )}
                {thesisEval.status === "invalidated" && thesisEval.invalidationPrice && (
                  <span>≤ {formatRupiah(thesisEval.invalidationPrice)}</span>
                )}
              </div>
            )}

            <MiniStockSparkline
              ticker={node.ticker}
              range={node.range}
              provider={provider}
              isWarm={isWarm}
              thesisTargetPrice={node.thesisTargetPrice}
              invalidationPrice={node.invalidationPrice}
            />

            {/* Input Manual Target & Invalidasi Tesis */}
            {readOnly ? (
              (node.thesisTargetPrice || node.invalidationPrice) && (
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono tnum">
                  <div
                    className={`px-1.5 py-0.5 rounded-[2px] border flex items-center justify-between ${
                      isWarm
                        ? "bg-[#F4F3EE] border-[#DFDAD0]"
                        : "bg-[#080B11] border-[#1B2230]"
                    }`}
                  >
                    <span className={isWarm ? "text-[#0D6343]" : "text-[#4ADE80]"}>Target</span>
                    <span>
                      {node.thesisTargetPrice ? formatRupiah(node.thesisTargetPrice) : "—"}
                    </span>
                  </div>
                  <div
                    className={`px-1.5 py-0.5 rounded-[2px] border flex items-center justify-between ${
                      isWarm
                        ? "bg-[#F4F3EE] border-[#DFDAD0]"
                        : "bg-[#080B11] border-[#1B2230]"
                    }`}
                  >
                    <span className={isWarm ? "text-[#990F3D]" : "text-[#FCA5A5]"}>Inval</span>
                    <span>
                      {node.invalidationPrice ? formatRupiah(node.invalidationPrice) : "—"}
                    </span>
                  </div>
                </div>
              )
            ) : (
              <div
                className="grid grid-cols-2 gap-1.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <ThesisPriceMiniInput
                  id={`stock-target-${node.id}`}
                  label="Target"
                  value={node.thesisTargetPrice}
                  placeholder="Rp —"
                  accentClass={isWarm ? "text-[#0D6343]" : "text-[#4ADE80]"}
                  isWarm={isWarm}
                  onCommit={(nextVal) =>
                    onUpdateNode(node.id, { thesisTargetPrice: nextVal })
                  }
                />
                <ThesisPriceMiniInput
                  id={`stock-inval-${node.id}`}
                  label="Inval"
                  value={node.invalidationPrice}
                  placeholder="Rp —"
                  accentClass={isWarm ? "text-[#990F3D]" : "text-[#FCA5A5]"}
                  isWarm={isWarm}
                  onCommit={(nextVal) =>
                    onUpdateNode(node.id, { invalidationPrice: nextVal })
                  }
                />
              </div>
            )}

            <div
              className="flex items-center justify-between gap-1.5 text-[10px] font-mono tnum"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1">
                {readOnly ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-[2px] border font-semibold ${
                      isWarm
                        ? "bg-[#1D1F23] border-[#1D1F23] text-white"
                        : "bg-[#161E2B] border-[#2DD4BF]/50 text-[#2DD4BF]"
                    }`}
                  >
                    {node.range}
                  </span>
                ) : (
                  (["1Bl", "3Bl", "1Th"] as const).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => onUpdateNode(node.id, { range: tf })}
                      className={`px-1.5 py-0.5 rounded-[2px] border transition ${
                        node.range === tf
                          ? isWarm
                            ? "bg-[#1D1F23] border-[#1D1F23] text-white font-semibold"
                            : "bg-[#161E2B] border-[#2DD4BF]/50 text-[#2DD4BF] font-semibold"
                          : isWarm
                          ? "bg-[#F4F3EE] border-[#DFDAD0] text-[#5A6068] hover:text-[#1D1F23]"
                          : "bg-[#080B11] border-[#1B2230] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {tf}
                    </button>
                  ))
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className={isWarm ? "text-[#5A6068]" : "text-slate-400"}>
                  P/E {pe > 0 ? formatMultiple(pe, 1) : "-"}
                  {div > 0 ? ` · Div ${formatPersen(div, 1)}` : ""}
                </span>
                {onOpenTickerInTerminal && (
                  <button
                    type="button"
                    onClick={() => onOpenTickerInTerminal(node.ticker)}
                    title={`Buka ${node.ticker} di Terminal`}
                    className={`inline-flex items-center gap-0.5 font-sans font-semibold transition ${
                      isWarm
                        ? "text-[#1E7B85] hover:text-[#1D1F23]"
                        : "text-[#2DD4BF] hover:text-white"
                    }`}
                  >
                    <span>Terminal</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* KONTEN 3: KARTU CATATAN TESIS */}
      {node.type === "note" && (
        <div className="p-3 pt-2 space-y-2">
          <div
            className={`flex items-center justify-between gap-2 pb-1.5 border-b pr-10 ${
              NOTE_TONE_STYLES[boardTheme][node.tone].header
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <StickyNote className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
              {readOnly ? (
                <h4 className="w-full text-xs font-semibold truncate">{node.title || "Catatan"}</h4>
              ) : (
                <input
                  id={`note-title-${node.id}`}
                  name={`note-title-${node.id}`}
                  type="text"
                  aria-label="Judul catatan tesis"
                  value={node.title}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateNode(node.id, { title: e.target.value })}
                  placeholder="Judul catatan..."
                  className="w-full bg-transparent text-xs font-semibold focus:outline-none truncate"
                />
              )}
            </div>
          </div>

          {readOnly ? (
            <p className="w-full text-[11.5px] leading-relaxed whitespace-pre-wrap select-text">
              {node.body}
            </p>
          ) : (
            <textarea
              id={`note-body-${node.id}`}
              name={`note-body-${node.id}`}
              aria-label="Isi catatan tesis"
              rows={6}
              value={node.body}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateNode(node.id, { body: e.target.value })}
              placeholder="Tulis tesis investasi, katalis, atau risiko utama di sini..."
              style={{ colorScheme: isWarm ? "light" : "dark" }}
              className="w-full bg-transparent text-[11.5px] leading-relaxed resize-y focus:outline-none placeholder:opacity-45"
            />
          )}

          {!readOnly && (
            <div
              className="flex items-center justify-between pt-1"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1.5">
                {(["slate", "ivory", "emerald", "crimson"] as const).map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    aria-label={`Warna catatan ${tone}`}
                    onClick={() => onUpdateNode(node.id, { tone })}
                    className={`w-3 h-3 rounded-full transition-transform ${
                      NOTE_TONE_STYLES[boardTheme][tone].dot
                    } ${node.tone === tone ? "scale-125 ring-2 ring-current/40" : "opacity-50 hover:opacity-100"}`}
                  />
                ))}
              </div>
              <span className="font-mono text-[9.5px] opacity-55">Tesis</span>
            </div>
          )}
        </div>
      )}

      {/* KONTEN 4: KARTU MAKRO PULSE LIVE */}
      {node.type === "macro" && (() => {
        const liveMacro = macroTickers.find(
          (m) => m.symbol.trim().toUpperCase() === node.symbol.trim().toUpperCase()
        );
        const changePct = liveMacro?.change ?? 0;
        const isUp = changePct >= 0;

        return (
          <div className="p-3 pt-2 space-y-2">
            <div className="flex items-start justify-between gap-2 pr-10">
              <div className="min-w-0">
                <div
                  className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-bold uppercase tracking-wider ${
                    isWarm ? "text-[#0D7680]" : "text-[#2DD4BF]"
                  }`}
                >
                  <Activity
                    className={`w-3 h-3 shrink-0 ${isWarm ? "text-[#0D7680]" : "text-[#2DD4BF]"}`}
                    aria-hidden="true"
                  />
                  <span className={isWarm ? "text-[#0D7680]" : "text-[#2DD4BF]"}>
                    Makro Pulse
                  </span>
                </div>
                <div className="font-mono font-bold text-sm tracking-tight mt-0.5">
                  {node.symbol}
                </div>
                <p
                  className={`text-[10px] truncate ${
                    isWarm ? "text-[#5A6068]" : "text-slate-400"
                  }`}
                >
                  {liveMacro?.name || node.name}
                </p>
              </div>

              <div className="text-right font-mono tnum shrink-0 pt-1">
                <div className="text-xs font-bold">
                  {liveMacro?.value ?? "—"}
                </div>
                {liveMacro && (
                  <div
                    className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${
                      isUp
                        ? isWarm
                          ? "text-[#0D6343]"
                          : "text-[#22C55E]"
                        : isWarm
                        ? "text-[#990F3D]"
                        : "text-[#EF4444]"
                    }`}
                  >
                    {isUp ? (
                      <TrendingUp className="w-2.5 h-2.5" />
                    ) : (
                      <TrendingDown className="w-2.5 h-2.5" />
                    )}
                    <span>{formatPersen(changePct, 2, true)}</span>
                  </div>
                )}
              </div>
            </div>

            {readOnly ? (
              <p
                className={`w-full rounded-[3px] border px-2 py-1.5 text-[10.5px] leading-snug whitespace-pre-wrap ${
                  isWarm
                    ? "bg-[#F6F3EB] border-[#E2DDD0] text-[#3B4048]"
                    : "bg-[#080B11] border-[#1B2230] text-slate-300"
                }`}
              >
                {node.note}
              </p>
            ) : (
              <textarea
                id={`macro-note-${node.id}`}
                name={`macro-note-${node.id}`}
                aria-label={`Catatan transmisi makro ${node.symbol}`}
                rows={2}
                value={node.note}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdateNode(node.id, { note: e.target.value })}
                placeholder="Catat jalur transmisi makro ke saham BEI..."
                style={{ colorScheme: isWarm ? "light" : "dark" }}
                className={`w-full rounded-[3px] border px-2 py-1.5 text-[10.5px] leading-snug resize-none focus:outline-none ${
                  isWarm
                    ? "bg-[#F6F3EB] border-[#E2DDD0] text-[#3B4048] focus:border-[#0D7680]"
                    : "bg-[#080B11] border-[#1B2230] text-slate-300 focus:border-[#2DD4BF]/50"
                }`}
              />
            )}
          </div>
        );
      })()}

      {/* KONTEN 5: KARTU VIDEO KLIPING (FT VIDEO DESK) */}
      {node.type === "video" && (
        <div className="p-3 pt-2 space-y-2">
          <div className="flex items-center justify-between gap-2 pr-10 text-[10px] font-mono">
            <span
              className={`inline-flex items-center gap-1 font-semibold truncate ${
                isWarm ? "text-[#990F3D]" : "text-[#FB7185]"
              }`}
            >
              <Video className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{node.channelName}</span>
            </span>
            <span className={isWarm ? "text-[#676E7E] shrink-0" : "text-slate-500 shrink-0"}>
              {node.publishedWib}
            </span>
          </div>

          <div
            className="relative w-full aspect-video rounded-[3px] overflow-hidden bg-black border border-black/20"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {isVideoPlaying ? (
              <>
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${node.videoId}?autoplay=1&rel=0`}
                  title={node.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
                <button
                  type="button"
                  onClick={() => setIsVideoPlaying(false)}
                  aria-label="Tutup pemutar video"
                  className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white hover:bg-black transition"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsVideoPlaying(true)}
                aria-label={`Putar video ${node.title}`}
                className="group relative w-full h-full block text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={node.thumbnailUrl}
                  alt={node.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition duration-300"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/15 transition">
                  <span className="w-10 h-10 rounded-full bg-[#E11D48] text-white shadow-lg flex items-center justify-center group-hover:scale-110 transition">
                    <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                </span>
                {(node.isLive || node.durationLabel) && (
                  <span
                    className={`absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold ${
                      node.isLive ? "bg-[#E11D48] text-white" : "bg-black/80 text-white"
                    }`}
                  >
                    {node.isLive ? "LIVE" : node.durationLabel}
                  </span>
                )}
              </button>
            )}
          </div>

          <h4 className="font-serif font-bold text-[13px] leading-snug line-clamp-2">
            {node.title}
          </h4>

          <div
            className={`pt-1.5 border-t flex flex-wrap items-center justify-between gap-1.5 text-[10px] ${
              isWarm ? "border-[#E6E3DA]" : "border-[#1A2130]"
            }`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center gap-1">
              {node.matchedTickers.slice(0, 3).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onOpenTickerInTerminal?.(t)}
                  className={`px-1.5 py-0.5 rounded-[2px] font-mono font-semibold border transition ${
                    isWarm
                      ? "bg-[#F4F3EE] border-[#D5D2C9] text-[#1D1F23] hover:border-[#1E7B85]"
                      : "bg-[#131924] border-[#253145] text-[#2DD4BF] hover:border-[#2DD4BF]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <a
              href={node.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-0.5 font-mono transition ${
                isWarm
                  ? "text-[#1E7B85] hover:underline"
                  : "text-slate-400 hover:text-[#2DD4BF]"
              }`}
            >
              <span>YouTube</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

export const CanvasNodeCard = React.memo(CanvasNodeCardInner);
