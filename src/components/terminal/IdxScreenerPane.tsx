"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Crosshair,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import {
  useHoveredTicker,
  useIsTickerHovered,
  useSetHoveredTicker,
} from "./TerminalHoverLinkContext";
import { formatDesimal, formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import {
  IDX_THEMATIC_BASKETS,
  IDX_THEMATIC_BASKET_BY_ID,
  type IdxThematicBasketId,
  type IdxUniverseId,
} from "@/lib/idx-universe";
import { getScreenerUniverse, type MarketProvider } from "@/lib/market-data";
import {
  DEFAULT_SCREENER_FILTERS,
  SCREENER_PRESETS,
  applyScreenerPreset,
  buildScreenerQuadrantPoints,
  filterAndSortScreenerRows,
  filterNonCollidingTicks,
  getScreenerSectors,
  resolveScreenerLabelPlacements,
  type ScreenerFilters,
  type ScreenerQuadrantAxisMode,
  type ScreenerQuadrantId,
  type ScreenerQuadrantPoint,
  type ScreenerSortKey,
  type ScreenerStockRow,
} from "@/lib/stock-screener";
import { EASE_TERMINAL } from "./terminalMotion";

interface IdxScreenerPaneProps {
  provider: MarketProvider;
  selectedTicker: string;
  customWatchlist: string[];
  isWatchlistFull?: boolean;
  onSelectTicker?: (ticker: string) => void;
  onToggleWatchlist?: (ticker: string) => void;
  onOpenCanvas?: () => void;
}

const screenerClientCache = new Map<
  string,
  { rows: ScreenerStockRow[]; isFallback: boolean; timestamp: string }
>();

const QUADRANT_DOT_STYLE: Record<
  ScreenerQuadrantId,
  { fill: string; stroke: string; badge: string; label: string }
> = {
  undervalued_quality: {
    fill: "#22C55E",
    stroke: "#86EFAC",
    badge: "bg-[#22C55E]/15 text-[var(--term-bull)] border-[#22C55E]/35",
    label: "Sweet Spot",
  },
  premium_quality: {
    fill: "#2DD4BF",
    stroke: "#99F6E4",
    badge: "bg-[#1E7B85]/20 text-[var(--term-teal-bright)] border-[#2DD4BF]/35",
    label: "Premium Quality",
  },
  value_trap: {
    fill: "#F59E0B",
    stroke: "#FDE68A",
    badge: "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35",
    label: "Cek Kualitas",
  },
  expensive_weak: {
    fill: "#EF4444",
    stroke: "#FCA5A5",
    badge: "bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/35",
    label: "Premi Tinggi",
  },
};

function getGradeBadgeClass(grade: ScreenerStockRow["quantGrade"]): string {
  if (grade === "A+" || grade === "A") {
    return "bg-[#22C55E]/15 text-[var(--term-bull)] border-[#22C55E]/35";
  }
  if (grade === "B+" || grade === "B") {
    return "bg-[#1E7B85]/20 text-[var(--term-teal-bright)] border-[#2DD4BF]/35";
  }
  if (grade === "C") {
    return "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35";
  }
  if (grade === "D") {
    return "bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/35";
  }
  return "bg-white/[0.05] text-slate-400 border-[var(--term-border)]";
}

interface ScreenerQuadrantSyncProps {
  points: ScreenerQuadrantPoint[];
  selectedTicker: string;
  children: (inspectedPoint: ScreenerQuadrantPoint | null) => React.ReactNode;
}

/**
 * Mengisolasi langganan `useHoveredTicker()` khusus untuk scatter plot & kartu inspektor,
 * sehingga hover baris tidak memicu re-render tabel Screener.
 */
const ScreenerQuadrantSync: React.FC<ScreenerQuadrantSyncProps> = ({
  points,
  selectedTicker,
  children,
}) => {
  const hoveredTicker = useHoveredTicker();
  const inspectedPoint: ScreenerQuadrantPoint | null = useMemo(() => {
    if (points.length === 0) return null;
    if (hoveredTicker) {
      const hovered = points.find((p) => p.ticker === hoveredTicker);
      if (hovered) return hovered;
    }
    const activeStockPt = points.find((p) => p.ticker === selectedTicker);
    return activeStockPt ?? points[0];
  }, [points, hoveredTicker, selectedTicker]);

  return <>{children(inspectedPoint)}</>;
};

interface ScreenerTableRowShellProps {
  ticker: string;
  isCurrent: boolean;
  onHover: (ticker: string | null) => void;
  children: React.ReactNode;
}

const ScreenerTableRowShell: React.FC<ScreenerTableRowShellProps> = ({
  ticker,
  isCurrent,
  onHover,
  children,
}) => {
  const isLinkedHovered = useIsTickerHovered(ticker);
  const rowClasses = isCurrent
    ? "bg-[#1E7B85]/14 border-l-2 border-[var(--term-teal-bright)]"
    : isLinkedHovered
    ? "bg-[#2DD4BF]/[0.08] border-l-2 border-[#2DD4BF]/75"
    : "hover:bg-[var(--term-hover)] border-l-2 border-transparent";

  return (
    <tr
      data-linked-hover={isLinkedHovered ? "true" : undefined}
      onMouseEnter={() => onHover(ticker)}
      onMouseLeave={() => onHover(null)}
      className={`transition-colors ${rowClasses}`}
    >
      {children}
    </tr>
  );
};

export const IdxScreenerPane: React.FC<IdxScreenerPaneProps> = ({
  provider,
  selectedTicker,
  customWatchlist,
  isWatchlistFull = false,
  onSelectTicker,
  onToggleWatchlist,
  onOpenCanvas,
}) => {
  const { pinStockToCanvas } = useUserCloudData();
  const [universe, setUniverse] = useState<IdxUniverseId>("idx30");
  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_SCREENER_FILTERS);
  const [axisMode, setAxisMode] = useState<ScreenerQuadrantAxisMode>("pe_vs_roe");
  const setHoveredTicker = useSetHoveredTicker();
  const [refreshSeq, setRefreshSeq] = useState<number>(0);
  const [canvasToast, setCanvasToast] = useState<{ ticker: string; name: string } | null>(null);

  const cacheKey = `${provider}:${universe}`;
  const [dataByKey, setDataByKey] = useState<
    Record<string, { rows: ScreenerStockRow[]; isFallback: boolean; timestamp: string }>
  >(() => {
    const init: Record<
      string,
      { rows: ScreenerStockRow[]; isFallback: boolean; timestamp: string }
    > = {};
    screenerClientCache.forEach((val, key) => {
      init[key] = val;
    });
    return init;
  });

  const activeEntry = dataByKey[cacheKey] ?? screenerClientCache.get(cacheKey);
  const isLoading = !activeEntry;

  useEffect(() => {
    if (refreshSeq === 0 && screenerClientCache.has(cacheKey)) {
      return;
    }
    const controller = new AbortController();
    getScreenerUniverse(universe, controller.signal).then((res) => {
      if (controller.signal.aborted || !res) return;
      const entry = {
        rows: res.rows,
        isFallback: res.isFallback,
        timestamp: res.timestamp,
      };
      screenerClientCache.set(cacheKey, entry);
      setDataByKey((prev) => ({ ...prev, [cacheKey]: entry }));
    });
    return () => {
      controller.abort();
    };
  }, [universe, cacheKey, refreshSeq]);

  const rawRows = useMemo(() => activeEntry?.rows ?? [], [activeEntry]);
  const sectors = useMemo(() => getScreenerSectors(rawRows), [rawRows]);
  const filteredRows = useMemo(
    () => filterAndSortScreenerRows(rawRows, filters),
    [rawRows, filters]
  );
  const quadrantData = useMemo(
    () => buildScreenerQuadrantPoints(filteredRows, axisMode),
    [filteredRows, axisMode]
  );

  const watchSet = useMemo(() => new Set(customWatchlist), [customWatchlist]);

  // Top 7 highest-market-cap points get permanent clean labels on the scatter plot
  const topLabeledTickers = useMemo(() => {
    const top = [...filteredRows]
      .sort((a, b) => b.marketCapTrillion - a.marketCapTrillion)
      .slice(0, 7)
      .map((r) => r.ticker);
    return new Set(top);
  }, [filteredRows]);

  const handleToggleSort = useCallback((key: ScreenerSortKey) => {
    setFilters((prev) => {
      if (prev.sortKey === key) {
        return { ...prev, sortDir: prev.sortDir === "desc" ? "asc" : "desc" };
      }
      // Valuation ratios (P/E, PBV) default ascending (cheapest first); quality/yield default descending
      const defaultDir = key === "peRatio" || key === "pbvRatio" ? "asc" : "desc";
      return { ...prev, sortKey: key, sortDir: defaultDir };
    });
  }, []);

  const handlePinToCanvas = useCallback(
    (row: ScreenerStockRow) => {
      pinStockToCanvas({
        ticker: row.ticker,
        name: row.name,
        sector: row.sector,
      });
      setCanvasToast({ ticker: row.ticker, name: row.name });
    },
    [pinStockToCanvas]
  );

  const handleRefresh = useCallback(() => {
    screenerClientCache.delete(cacheKey);
    setDataByKey((prev) => {
      const next = { ...prev };
      delete next[cacheKey];
      return next;
    });
    setRefreshSeq((n) => n + 1);
  }, [cacheKey]);

  const isCustomFilterActive =
    filters.query.trim() !== "" ||
    filters.sector !== "ALL" ||
    filters.preset !== "all" ||
    filters.maxPe !== null ||
    filters.maxPbv !== null ||
    filters.minRoe !== null ||
    filters.minDivYield !== null ||
    filters.minQuantScore !== null;

  const renderSortIcon = (key: ScreenerSortKey) => {
    if (filters.sortKey !== key) {
      return <ArrowUpDown className="w-2.5 h-2.5 opacity-35 inline ml-0.5" aria-hidden="true" />;
    }
    return filters.sortDir === "asc" ? (
      <ArrowUp className="w-2.5 h-2.5 text-[var(--term-teal-bright)] inline ml-0.5" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 text-[var(--term-teal-bright)] inline ml-0.5" aria-hidden="true" />
    );
  };

  return (
    <div className="p-4 md:p-5 space-y-4 text-xs font-sans">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[var(--term-border)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-[var(--term-teal-bright)]" aria-hidden="true" />
              <span>Screener Kuantitatif &amp; Peta Kuadran BEI</span>
            </h3>
            <span
              className={`px-2 py-0.5 rounded border font-mono text-[10px] ${
                activeEntry && !activeEntry.isFallback && provider === "yahoo"
                  ? "bg-[#1E7B85]/15 border-[#2DD4BF]/35 text-[var(--term-teal-bright)]"
                  : "bg-white/[0.04] border-[var(--term-border)] text-slate-400"
              }`}
            >
              {activeEntry && !activeEntry.isFallback && provider === "yahoo"
                ? "Yahoo Live"
                : "Acuan Ilustrasi"}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Saring emiten paling likuid BEI berdasarkan valuasi, ROE, dividen, dan Graham Margin of Safety.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Universe Toggle: IDX30 vs LQ45 */}
          <div
            className="inline-flex bg-[var(--term-bg)] p-0.5 rounded-md border border-[var(--term-border)]"
            role="group"
            aria-label="Pilih indeks semesta screener"
          >
            {(
              [
                { id: "idx30" as const, label: "IDX30 (30)" },
                { id: "lq45" as const, label: "LQ45 (45)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setUniverse(opt.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition ${
                  universe === opt.id
                    ? "bg-[var(--term-teal)] text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            title="Segarkan data screener"
            aria-label="Segarkan data screener"
            className="p-1.5 rounded-md bg-[var(--term-surface)] hover:bg-[var(--term-hover)] border border-[var(--term-border)] text-slate-300 hover:text-[var(--term-teal-bright)] transition disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[var(--term-teal-bright)]" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Strategy Preset Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SCREENER_PRESETS.map((preset) => {
          const isActive = filters.preset === preset.id && filters.thematicBasket === "ALL";
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setFilters((prev) => applyScreenerPreset(prev, preset.id))}
              title={preset.description}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] transition ${
                isActive
                  ? "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[var(--term-teal-bright)] font-semibold"
                  : "bg-[var(--term-surface)] border-[var(--term-border)] text-slate-300 hover:border-white/20 hover:text-white"
              }`}
            >
              {preset.id !== "all" && (
                <Sparkles className="w-3 h-3 opacity-80" aria-hidden="true" />
              )}
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Keranjang Tematik BEI */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter keranjang tematik BEI">
        <span className="text-[10.5px] font-mono text-slate-500 mr-0.5">Tema BEI:</span>
        <button
          type="button"
          onClick={() => setFilters((prev) => ({ ...prev, thematicBasket: "ALL" }))}
          className={`px-2 py-0.5 rounded border text-[10.5px] transition ${
            filters.thematicBasket === "ALL"
              ? "bg-[var(--term-hover)] border-[#2DD4BF]/40 text-[var(--term-teal-bright)] font-semibold"
              : "bg-[var(--term-surface)] border-[var(--term-border)] text-slate-400 hover:text-slate-200"
          }`}
        >
          Semua
        </button>
        {IDX_THEMATIC_BASKETS.map((basket) => {
          const isSelected = filters.thematicBasket === basket.id;
          return (
            <button
              key={basket.id}
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  thematicBasket: isSelected ? "ALL" : (basket.id as IdxThematicBasketId),
                }))
              }
              title={basket.description}
              className={`px-2 py-0.5 rounded border text-[10.5px] transition ${
                isSelected
                  ? "bg-[var(--term-teal)] border-[var(--term-teal-bright)] text-white font-semibold"
                  : "bg-[var(--term-surface)] border-[var(--term-border)] text-slate-300 hover:border-white/20 hover:text-white"
              }`}
            >
              {basket.label}
            </button>
          );
        })}
        {filters.thematicBasket !== "ALL" && IDX_THEMATIC_BASKET_BY_ID.get(filters.thematicBasket) && (
          <span className="text-[10px] text-slate-400 italic ml-1">
            {IDX_THEMATIC_BASKET_BY_ID.get(filters.thematicBasket)!.description}
          </span>
        )}
      </div>

      {/* Compact Filter Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 bg-[var(--term-elevated)] border border-[var(--term-border)] rounded-lg p-2.5">
        <div className="col-span-2 sm:col-span-1 relative">
          <Search
            className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="screener-search-input"
            name="screenerSearch"
            type="text"
            value={filters.query}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, query: e.target.value, preset: "all" }))
            }
            placeholder="Cari kode / nama..."
            aria-label="Cari kode atau nama emiten di screener"
            className="w-full pl-7 pr-2 py-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-slate-200 placeholder:text-slate-500 text-[11px] focus:outline-none focus:border-[var(--term-teal-bright)]"
          />
        </div>

        <select
          id="screener-sector-select"
          name="screenerSector"
          aria-label="Filter sektor screener"
          value={filters.sector}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, sector: e.target.value, preset: "all" }))
          }
          className="px-2 py-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-slate-200 text-[11px] focus:outline-none focus:border-[var(--term-teal-bright)]"
        >
          <option value="ALL">Semua Sektor</option>
          {sectors.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>

        <select
          id="screener-max-pe"
          name="screenerMaxPe"
          aria-label="Filter P/E maksimum"
          value={filters.maxPe === null ? "" : String(filters.maxPe)}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              maxPe: e.target.value ? Number(e.target.value) : null,
              preset: "all",
            }))
          }
          className="px-2 py-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-slate-200 text-[11px] focus:outline-none focus:border-[var(--term-teal-bright)]"
        >
          <option value="">P/E: Semua</option>
          <option value="10">P/E ≤ 10x</option>
          <option value="15">P/E ≤ 15x</option>
          <option value="20">P/E ≤ 20x</option>
          <option value="25">P/E ≤ 25x</option>
        </select>

        <select
          id="screener-min-roe"
          name="screenerMinRoe"
          aria-label="Filter ROE minimum"
          value={filters.minRoe === null ? "" : String(filters.minRoe)}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              minRoe: e.target.value ? Number(e.target.value) : null,
              preset: "all",
            }))
          }
          className="px-2 py-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-slate-200 text-[11px] focus:outline-none focus:border-[var(--term-teal-bright)]"
        >
          <option value="">ROE: Semua</option>
          <option value="10">ROE ≥ 10%</option>
          <option value="14">ROE ≥ 14%</option>
          <option value="18">ROE ≥ 18%</option>
          <option value="20">ROE ≥ 20%</option>
        </select>

        <select
          id="screener-min-div"
          name="screenerMinDiv"
          aria-label="Filter Dividend Yield minimum"
          value={filters.minDivYield === null ? "" : String(filters.minDivYield)}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              minDivYield: e.target.value ? Number(e.target.value) : null,
              preset: "all",
            }))
          }
          className="px-2 py-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-slate-200 text-[11px] focus:outline-none focus:border-[var(--term-teal-bright)]"
        >
          <option value="">Dividen: Semua</option>
          <option value="2">Div ≥ 2%</option>
          <option value="4">Div ≥ 4%</option>
          <option value="6">Div ≥ 6%</option>
          <option value="8">Div ≥ 8%</option>
        </select>

        <div className="flex items-center justify-between gap-1.5">
          <span className="font-mono text-[10.5px] tnum text-slate-400">
            <strong className="text-slate-100">{filteredRows.length}</strong>/{rawRows.length}
          </span>
          {isCustomFilterActive && (
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_SCREENER_FILTERS)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.08] border border-[var(--term-border)] text-slate-300 text-[10.5px] transition"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Pin-to-Canvas Confirmation Toast */}
      <AnimatePresence>
        {canvasToast && (
          <motion.div
            key="screener-canvas-toast"
            role="status"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_TERMINAL }}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0D201F] border border-[#2DD4BF]/40 text-xs"
          >
            <div className="flex items-center gap-2 text-slate-100">
              <Check className="w-3.5 h-3.5 text-[var(--term-teal-bright)] shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-mono text-[var(--term-teal-bright)]">{canvasToast.ticker}</strong> (
                {canvasToast.name}) ditambahkan ke Papan Investigasi Canvas aktif.
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenCanvas && (
                <button
                  type="button"
                  onClick={onOpenCanvas}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--term-teal)] hover:bg-[#1E7B85]/85 text-white font-semibold text-[11px] transition"
                >
                  <Network className="w-3 h-3" aria-hidden="true" />
                  <span>Buka Canvas</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCanvasToast(null)}
                aria-label="Tutup notifikasi pin canvas"
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive 4-Quadrant Scatter Plot */}
      <div className="rounded-xl bg-[var(--term-elevated)] border border-[var(--term-border)] overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" aria-hidden="true" />
            <span className="font-semibold text-slate-100 text-xs">
              Peta 4 Kuadran Valuasi vs Kualitas
            </span>
            <span className="text-[10px] text-slate-500 hidden sm:inline">
              (ukuran gelembung = kapitalisasi pasar)
            </span>
          </div>

          <div
            className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10.5px]"
            role="group"
            aria-label="Mode sumbu peta kuadran"
          >
            <button
              type="button"
              onClick={() => setAxisMode("pe_vs_roe")}
              className={`px-2 py-0.5 rounded transition ${
                axisMode === "pe_vs_roe"
                  ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              P/E vs ROE
            </button>
            <button
              type="button"
              onClick={() => setAxisMode("mos_vs_quant")}
              className={`px-2 py-0.5 rounded transition ${
                axisMode === "mos_vs_quant"
                  ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Graham MoS vs Quant
            </button>
          </div>
        </div>

        <ScreenerQuadrantSync points={quadrantData.points} selectedTicker={selectedTicker}>
          {(inspectedPoint) => (
            <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* SVG Plot Area */}
          <div className="lg:col-span-8 relative rounded-lg bg-[var(--term-bg)] border border-[var(--term-border)] p-2">
            {isLoading ? (
              <div className="h-[245px] flex items-center justify-center text-slate-400 text-xs">
                Memuat semesta {universe.toUpperCase()}...
              </div>
            ) : quadrantData.points.length === 0 ? (
              <div className="h-[245px] flex items-center justify-center text-slate-400 text-xs">
                Tidak ada emiten lolos filter untuk dipetakan pada sumbu ini.
              </div>
            ) : (
              <svg
                viewBox="0 0 640 280"
                className="w-full h-[245px] block select-none"
                role="img"
                aria-label={`Scatter plot 4 kuadran ${quadrantData.xLabel} terhadap ${quadrantData.yLabel}`}
              >
                {/* Plot Area Constants: left=48, right=622, top=22, bottom=242 -> width=574, height=220 */}
                {(() => {
                  const left = 48;
                  const top = 22;
                  const plotW = 574;
                  const plotH = 220;
                  const midX = left + (quadrantData.xMidPct / 100) * plotW;
                  const midY = top + (1 - quadrantData.yMidPct / 100) * plotH;

                  // Highlight Sweet Spot quadrant softly
                  const sweetRect =
                    axisMode === "pe_vs_roe"
                      ? { x: left, y: top, w: midX - left, h: midY - top }
                      : { x: midX, y: top, w: left + plotW - midX, h: midY - top };

                  const safeXTicks = filterNonCollidingTicks(quadrantData.xTicks, plotW, 42);
                  const safeYTicks = filterNonCollidingTicks(quadrantData.yTicks, plotH, 18);
                  const labelPlacements = resolveScreenerLabelPlacements(quadrantData.points, {
                    left,
                    top,
                    plotW,
                    plotH,
                    permanentTickers: topLabeledTickers,
                    inspectedTicker: inspectedPoint?.ticker,
                    selectedTicker,
                  });

                  return (
                    <>
                      {/* Sweet Spot Tint */}
                      <rect
                        x={sweetRect.x}
                        y={sweetRect.y}
                        width={Math.max(0, sweetRect.w)}
                        height={Math.max(0, sweetRect.h)}
                        fill="rgba(34, 197, 94, 0.06)"
                      />

                      {/* Outer Border */}
                      <rect
                        x={left}
                        y={top}
                        width={plotW}
                        height={plotH}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="1"
                      />

                      {/* Midpoint Quadrant Hairlines */}
                      <line
                        x1={midX}
                        y1={top}
                        x2={midX}
                        y2={top + plotH}
                        stroke="rgba(45, 212, 191, 0.35)"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                      <line
                        x1={left}
                        y1={midY}
                        x2={left + plotW}
                        y2={midY}
                        stroke="rgba(45, 212, 191, 0.35)"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />

                      {/* Quadrant Corner Labels */}
                      <text
                        x={left + 8}
                        y={top + 14}
                        fill={axisMode === "pe_vs_roe" ? "#4ADE80" : "#94A3B8"}
                        fontSize="10"
                        fontWeight="600"
                      >
                        {quadrantData.quadrantLabels.topLeft}
                      </text>
                      <text
                        x={left + plotW - 8}
                        y={top + 14}
                        textAnchor="end"
                        fill={axisMode === "mos_vs_quant" ? "#4ADE80" : "#2DD4BF"}
                        fontSize="10"
                        fontWeight="600"
                      >
                        {quadrantData.quadrantLabels.topRight}
                      </text>
                      <text
                        x={left + 8}
                        y={top + plotH - 8}
                        fill="#94A3B8"
                        fontSize="9.5"
                      >
                        {quadrantData.quadrantLabels.bottomLeft}
                      </text>
                      <text
                        x={left + plotW - 8}
                        y={top + plotH - 8}
                        textAnchor="end"
                        fill="#F87171"
                        fontSize="9.5"
                      >
                        {quadrantData.quadrantLabels.bottomRight}
                      </text>

                      {/* X Ticks */}
                      {safeXTicks.map((tk) => {
                        const tx = left + (tk.pct / 100) * plotW;
                        return (
                          <text
                            key={tk.label}
                            x={tx}
                            y={top + plotH + 15}
                            textAnchor="middle"
                            fill="#64748B"
                            fontSize="9.5"
                            fontFamily="monospace"
                          >
                            {tk.label}
                          </text>
                        );
                      })}

                      {/* Y Ticks */}
                      {safeYTicks.map((tk) => {
                        const ty = top + (1 - tk.pct / 100) * plotH;
                        return (
                          <text
                            key={tk.label}
                            x={left - 6}
                            y={ty + 3}
                            textAnchor="end"
                            fill="#64748B"
                            fontSize="9.5"
                            fontFamily="monospace"
                          >
                            {tk.label}
                          </text>
                        );
                      })}

                      {/* Axis Footnote Label */}
                      <text
                        x={left + plotW / 2}
                        y={274}
                        textAnchor="middle"
                        fill="#94A3B8"
                        fontSize="9.5"
                      >
                        {quadrantData.xLabel}
                      </text>

                      {/* Data Points (circles pass first, labels pass second so bubbles never occlude text) */}
                      {quadrantData.points.map((pt) => {
                        const cx = left + (pt.xPct / 100) * plotW;
                        const cy = top + (1 - pt.yPct / 100) * plotH;
                        const style = QUADRANT_DOT_STYLE[pt.quadrant];
                        const isInspected = inspectedPoint?.ticker === pt.ticker;
                        const isSelectedStock = selectedTicker === pt.ticker;

                        return (
                          <g
                            key={pt.ticker}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredTicker(pt.ticker)}
                            onMouseLeave={() => setHoveredTicker(null)}
                            onClick={() => onSelectTicker?.(pt.ticker)}
                          >
                            {(isInspected || isSelectedStock) && (
                              <circle
                                cx={cx}
                                cy={cy}
                                r={pt.radius + 4}
                                fill="none"
                                stroke="#2DD4BF"
                                strokeWidth="1.5"
                                strokeOpacity="0.85"
                              />
                            )}
                            <circle
                              cx={cx}
                              cy={cy}
                              r={pt.radius}
                              fill={style.fill}
                              fillOpacity={isInspected ? 0.95 : 0.72}
                              stroke={style.stroke}
                              strokeWidth={isInspected ? 1.5 : 0.8}
                            />
                          </g>
                        );
                      })}

                      {/* Anti-Collision Ticker Labels Layer (always rendered above bubbles with halo) */}
                      {quadrantData.points.map((pt) => {
                        const placement = labelPlacements.get(pt.ticker);
                        if (!placement) return null;
                        const isInspected = inspectedPoint?.ticker === pt.ticker;

                        return (
                          <text
                            key={`lbl-${pt.ticker}`}
                            x={placement.x}
                            y={placement.y}
                            textAnchor={placement.textAnchor}
                            fill={isInspected ? "#FFFFFF" : "#E2E8F0"}
                            stroke="#080A0F"
                            strokeWidth="3"
                            paintOrder="stroke"
                            fontSize={isInspected ? "10.5" : "9"}
                            fontWeight={isInspected ? "700" : "600"}
                            fontFamily="monospace"
                            className="pointer-events-none"
                          >
                            {pt.ticker}
                          </text>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            )}
          </div>

          {/* Right Inspector Card for Hovered / Selected Quadrant Bubble */}
          <div className="lg:col-span-4 rounded-lg bg-[var(--term-bg)] border border-[var(--term-border)] p-3 flex flex-col justify-between gap-2.5">
            {inspectedPoint ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-sm text-white">
                          {inspectedPoint.ticker}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded border font-mono text-[9.5px] font-semibold ${
                            QUADRANT_DOT_STYLE[inspectedPoint.quadrant].badge
                          }`}
                        >
                          {QUADRANT_DOT_STYLE[inspectedPoint.quadrant].label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {inspectedPoint.name}
                      </p>
                      <span className="text-[10px] text-slate-500">{inspectedPoint.sector}</span>
                    </div>

                    <div className="text-right font-mono tnum shrink-0">
                      <div className="text-xs font-bold text-slate-100">
                        {formatRupiah(inspectedPoint.price)}
                      </div>
                      <div
                        className={`text-[10.5px] font-semibold ${
                          inspectedPoint.changePercent >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                        }`}
                      >
                        {formatPersen(inspectedPoint.changePercent, 2, true)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 font-mono tnum text-[11px]">
                    <div className="p-2 rounded bg-[var(--term-surface)] border border-[var(--term-border)]">
                      <span className="text-[9.5px] text-slate-500 block font-sans">
                        {axisMode === "pe_vs_roe" ? "Valuasi P/E" : "Graham MoS"}
                      </span>
                      <span className="text-slate-100 font-semibold">
                        {axisMode === "pe_vs_roe"
                          ? formatMultiple(inspectedPoint.xRaw, 1)
                          : formatPersen(inspectedPoint.xRaw, 1, true)}
                      </span>
                    </div>
                    <div className="p-2 rounded bg-[var(--term-surface)] border border-[var(--term-border)]">
                      <span className="text-[9.5px] text-slate-500 block font-sans">
                        {axisMode === "pe_vs_roe" ? "ROE" : "Skor Quant"}
                      </span>
                      <span className="text-slate-100 font-semibold">
                        {axisMode === "pe_vs_roe"
                          ? formatPersen(inspectedPoint.yRaw, 1)
                          : `${inspectedPoint.yRaw}/100 (${inspectedPoint.quantGrade})`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[var(--term-border)]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectTicker?.(inspectedPoint.ticker)}
                      className="flex-1 py-1.5 px-2.5 rounded bg-[var(--term-teal)] hover:bg-[#1E7B85]/85 text-white font-semibold text-[11px] transition"
                    >
                      Analisis {inspectedPoint.ticker}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const row = filteredRows.find((r) => r.ticker === inspectedPoint.ticker);
                        if (row) handlePinToCanvas(row);
                      }}
                      className="py-1.5 px-2.5 rounded bg-[var(--term-elevated)] hover:bg-[var(--term-hover)] border border-[#2DD4BF]/35 text-[var(--term-teal-bright)] font-medium text-[11px] transition inline-flex items-center gap-1"
                    >
                      <Network className="w-3 h-3" aria-hidden="true" />
                      <span>Pin Canvas</span>
                    </button>
                  </div>
                  {quadrantData.omittedCount > 0 && (
                    <p className="text-[10px] text-slate-500 leading-snug">
                      {quadrantData.omittedCount} emiten belum dipetakan karena P/E negatif atau metrik belum tersedia.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-[11px]">
                Arahkan kursor ke titik emiten pada grafik untuk melihat ringkasan cepat.
              </div>
            )}
          </div>
        </div>
          )}
        </ScreenerQuadrantSync>
      </div>

      {/* High-Density Sortable Screener Table */}
      <div className="rounded-xl bg-[var(--term-elevated)] border border-[var(--term-border)] overflow-hidden">
        <div className="overflow-x-auto terminal-scroll max-h-[420px]">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-[var(--term-elevated)] border-b border-[var(--term-border)] text-[10.5px] text-slate-400 font-medium">
              <tr>
                <th className="py-2 px-3 min-w-[145px]">Emiten</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("price")}
                    className="hover:text-white transition"
                  >
                    Harga{renderSortIcon("price")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("changePercent")}
                    className="hover:text-white transition"
                  >
                    1H %{renderSortIcon("changePercent")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("marketCapTrillion")}
                    className="hover:text-white transition"
                  >
                    Mkt Cap{renderSortIcon("marketCapTrillion")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("peRatio")}
                    className="hover:text-white transition"
                  >
                    P/E{renderSortIcon("peRatio")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("pbvRatio")}
                    className="hover:text-white transition"
                  >
                    PBV{renderSortIcon("pbvRatio")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("roe")}
                    className="hover:text-white transition"
                  >
                    ROE{renderSortIcon("roe")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("dividendYield")}
                    className="hover:text-white transition"
                  >
                    Div %{renderSortIcon("dividendYield")}
                  </button>
                </th>
                <th className="py-2 px-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("grahamMosPct")}
                    className="hover:text-white transition"
                  >
                    Graham MoS{renderSortIcon("grahamMosPct")}
                  </button>
                </th>
                <th className="py-2 px-2 text-center whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("quantScore")}
                    className="hover:text-white transition"
                  >
                    Quant{renderSortIcon("quantScore")}
                  </button>
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--term-border)] text-[11.5px]">
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    Memuat kuotasi &amp; skor kuantitatif {universe.toUpperCase()}...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    Tidak ada emiten yang cocok dengan kombinasi filter saat ini. Coba longgarkan batas P/E atau ROE.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const isCurrent = row.ticker === selectedTicker;
                  const isWatched = watchSet.has(row.ticker);
                  const isUp = row.changePercent >= 0;

                  return (
                    <ScreenerTableRowShell
                      key={row.ticker}
                      ticker={row.ticker}
                      isCurrent={isCurrent}
                      onHover={setHoveredTicker}
                    >
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          onClick={() => onSelectTicker?.(row.ticker)}
                          className="text-left group block max-w-[175px]"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-100 group-hover:text-[var(--term-teal-bright)] transition">
                              {row.ticker}
                            </span>
                            {row.inIdx30 && (
                              <span className="px-1 py-0 rounded bg-white/[0.05] text-[9px] font-mono text-slate-400">
                                IDX30
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 truncate block">
                            {row.name}
                          </span>
                        </button>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tnum text-slate-100 font-medium whitespace-nowrap">
                        {formatRupiah(row.price)}
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-mono tnum font-semibold whitespace-nowrap ${
                          isUp ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                        }`}
                      >
                        {formatPersen(row.changePercent, 2, true)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tnum text-slate-300 whitespace-nowrap">
                        {row.marketCapTrillion > 0
                          ? `Rp ${formatDesimal(row.marketCapTrillion, 0)} T`
                          : "—"}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tnum text-slate-200 whitespace-nowrap">
                        {row.peRatio !== undefined ? formatMultiple(row.peRatio, 1) : "—"}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tnum text-slate-200 whitespace-nowrap">
                        {row.pbvRatio !== undefined ? formatMultiple(row.pbvRatio, 2) : "—"}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tnum text-slate-200 whitespace-nowrap">
                        {row.roe !== undefined ? formatPersen(row.roe, 1) : "—"}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tnum text-slate-200 whitespace-nowrap">
                        {row.dividendYield !== undefined && row.dividendYield > 0
                          ? formatPersen(row.dividendYield, 1)
                          : "—"}
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-mono tnum font-semibold whitespace-nowrap ${
                          row.grahamMosPct === undefined
                            ? "text-slate-500"
                            : row.grahamMosPct >= 15
                            ? "text-[var(--term-bull)]"
                            : row.grahamMosPct >= 0
                            ? "text-[var(--term-teal-bright)]"
                            : "text-slate-400"
                        }`}
                      >
                        {row.grahamMosPct !== undefined
                          ? formatPersen(row.grahamMosPct, 1, true)
                          : "—"}
                      </td>
                      <td className="py-2 px-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tnum ${getGradeBadgeClass(
                            row.quantGrade
                          )}`}
                        >
                          <span>{row.quantGrade}</span>
                          {row.quantScore !== null && (
                            <span className="opacity-80">{row.quantScore}</span>
                          )}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {onToggleWatchlist && (
                            <button
                              type="button"
                              disabled={!isWatched && isWatchlistFull}
                              onClick={() => onToggleWatchlist(row.ticker)}
                              title={
                                isWatched
                                  ? `Hapus ${row.ticker} dari Daftar Pantau`
                                  : `Tambah ${row.ticker} ke Daftar Pantau`
                              }
                              className={`p-1 rounded border transition ${
                                isWatched
                                  ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[var(--term-bull)]"
                                  : "bg-[var(--term-surface)] border-[var(--term-border)] text-slate-400 hover:text-white hover:border-white/25 disabled:opacity-40"
                              }`}
                            >
                              {isWatched ? (
                                <Check className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <Plus className="w-3 h-3" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePinToCanvas(row)}
                            title={`Pin ${row.ticker} ke Papan Investigasi Canvas`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--term-surface)] hover:bg-[#1E7B85]/25 border border-[var(--term-border)] hover:border-[#2DD4BF]/45 text-slate-300 hover:text-[var(--term-teal-bright)] text-[10.5px] font-medium transition"
                          >
                            <Network className="w-3 h-3" aria-hidden="true" />
                            <span>Pin</span>
                          </button>
                        </div>
                      </td>
                    </ScreenerTableRowShell>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
