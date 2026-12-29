"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  IChartApi,
  LineSeries,
  Time,
  createChart,
} from "lightweight-charts";
import { normalizeComparisonHistories } from "@/lib/compare";
import {
  formatNewsCategoryLabel,
  formatNewsTimestamp,
  formatNumber,
  formatPersen,
  formatRupiah,
  getJakartaDateKey,
} from "@/lib/format";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  getScreenerUniverse,
  HistoryRange,
  MarketHistoryPoint,
  MarketProvider,
  MarketQuote,
} from "@/lib/market-data";
import {
  buildMarketPulseSummary,
  buildOverviewStockPool,
  buildSectorHeatmap,
  buildTopMovers,
  type MoverFilterMode,
  type OverviewUniverseScope,
} from "@/lib/market-overview";
import {
  IDX_THEMATIC_BASKETS,
  getThematicBasketTickers,
  type IdxThematicBasketId,
} from "@/lib/idx-universe";
import type { ScreenerStockRow } from "@/lib/stock-screener";
import type { WatchlistEntryMeta } from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import {
  Activity,
  Calendar,
  Compass,
  ExternalLink,
  Flame,
  Globe,
  LayoutGrid,
  Newspaper,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { PhysicalFeedsSnapshot } from "@/lib/corridor-trackers";
import { CatalystCalendarPanel } from "./CatalystCalendarPanel";
import { MacroSensitivityMatrix } from "./MacroSensitivityMatrix";
import { SectorTreemapCanvas } from "./SectorTreemapCanvas";
import { useIsTickerHovered, useSetHoveredTicker } from "./TerminalHoverLinkContext";

interface OverviewHoverLinkButtonProps {
  ticker: string;
  onClick: () => void;
  title?: string;
  className: string;
  linkedClassName?: string;
  children: React.ReactNode;
}

const OverviewHoverLinkButton: React.FC<OverviewHoverLinkButtonProps> = ({
  ticker,
  onClick,
  title,
  className,
  linkedClassName = "ring-1 ring-inset ring-[#2DD4BF]/70 brightness-110",
  children,
}) => {
  const isLinkedHovered = useIsTickerHovered(ticker);
  const setHoveredTicker = useSetHoveredTicker();
  return (
    <button
      type="button"
      data-linked-hover={isLinkedHovered ? "true" : undefined}
      onClick={onClick}
      onMouseEnter={() => setHoveredTicker(ticker)}
      onMouseLeave={() => setHoveredTicker(null)}
      title={title}
      className={`${className} ${isLinkedHovered ? linkedClassName : ""}`}
    >
      {children}
    </button>
  );
};

interface MarketOverviewPaneProps {
  provider: MarketProvider;
  quotes: Record<string, MarketQuote>;
  macroTickers: MarketTickerItem[];
  customWatchlist: string[];
  watchlistNotes: Record<string, WatchlistEntryMeta>;
  liveNewsItems: LiveMarketNewsItem[];
  corridorSnapshot?: PhysicalFeedsSnapshot | null;
  onSelectStock: (ticker: string) => void;
  onSwitchToNews?: () => void;
  onOpenScreener?: () => void;
  compact?: boolean;
}

const UNIVERSE_SCOPE_OPTIONS: { id: OverviewUniverseScope; label: string }[] = [
  { id: "idx30", label: "IDX30" },
  { id: "lq45", label: "LQ45" },
  { id: "watchlist", label: "Pantauan" },
];

const overviewScreenerCache = new Map<string, ScreenerStockRow[]>();

const BENCHMARK_LINE_COLORS = ["#2DD4BF", "#F59E0B", "#A855F7", "#38BDF8", "#22C55E", "#FB7185"] as const;
const OVERVIEW_RANGES: ("3Bl" | "6Bl" | "1Th")[] = ["3Bl", "6Bl", "1Th"];
const YAHOO_BENCHMARKS = ["IHSG", "SP500", "GOLD", "BRENT"] as const;
const ILLUSTRATIVE_BENCHMARKS = ["IHSG", "BBCA", "TLKM", "ADRO"] as const;
const EXTRA_CURVE_CANDIDATES = ["BBCA", "BBRI", "BMRI", "TLKM", "ADRO", "ANTM"] as const;

function getHeatmapTileStyle(changePercent: number): {
  bg: string;
  border: string;
  text: string;
} {
  if (changePercent >= 2) {
    return {
      bg: "bg-[#059669]/45 hover:bg-[#059669]/60",
      border: "border-[#2EB886]/50",
      text: "text-emerald-100",
    };
  }
  if (changePercent > 0.05) {
    return {
      bg: "bg-[#2EB886]/25 hover:bg-[#2EB886]/40",
      border: "border-[#2EB886]/35",
      text: "text-emerald-200",
    };
  }
  if (changePercent <= -2) {
    return {
      bg: "bg-[#DC525F]/45 hover:bg-[#DC525F]/60",
      border: "border-[#DC525F]/55",
      text: "text-rose-100",
    };
  }
  if (changePercent < -0.05) {
    return {
      bg: "bg-[#DC525F]/25 hover:bg-[#DC525F]/40",
      border: "border-[#DC525F]/35",
      text: "text-rose-200",
    };
  }
  return {
    bg: "bg-[var(--term-hover)] hover:bg-[var(--term-hover)]",
    border: "border-[#28354A]",
    text: "text-slate-300",
  };
}

export const MarketOverviewPane: React.FC<MarketOverviewPaneProps> = ({
  provider,
  quotes,
  macroTickers,
  customWatchlist,
  watchlistNotes,
  liveNewsItems,
  corridorSnapshot = null,
  onSelectStock,
  onSwitchToNews,
  onOpenScreener,
  compact = false,
}) => {
  const [chartRange, setChartRange] = useState<"3Bl" | "6Bl" | "1Th">("3Bl");
  const [universeScope, setUniverseScope] = useState<OverviewUniverseScope>("idx30");
  const [selectedSector, setSelectedSector] = useState<string>("ALL");
  const [thematicBasket, setThematicBasket] = useState<IdxThematicBasketId | "ALL">("ALL");
  const [heatmapViewMode, setHeatmapViewMode] = useState<"treemap" | "grid">("treemap");
  const [moverMode, setMoverMode] = useState<MoverFilterMode>("gainers");
  const [compactSubTab, setCompactSubTab] = useState<
    "heatmap" | "macro" | "movers" | "catalysts" | "benchmark"
  >("heatmap");
  const [extraCurveTickers, setExtraCurveTickers] = useState<string[]>([]);
  const [universeRowsByKey, setUniverseRowsByKey] = useState<Record<string, ScreenerStockRow[]>>(
    () => {
      const initial: Record<string, ScreenerStockRow[]> = {};
      overviewScreenerCache.forEach((rows, k) => {
        initial[k] = rows;
      });
      return initial;
    }
  );
  const [benchmarkHistState, setBenchmarkHistState] = useState<{
    key: string;
    data: Record<string, MarketHistoryPoint[]>;
  }>({ key: "", data: {} });

  const universeCacheKey = `${provider}:${universeScope}`;
  const activeUniverseRows =
    universeScope === "watchlist"
      ? undefined
      : universeRowsByKey[universeCacheKey] ?? overviewScreenerCache.get(universeCacheKey);

  useEffect(() => {
    if (universeScope === "watchlist") return;
    if (overviewScreenerCache.has(universeCacheKey)) return;

    const controller = new AbortController();
    getScreenerUniverse(universeScope, controller.signal).then((res) => {
      if (controller.signal.aborted || !res || res.rows.length === 0) return;
      overviewScreenerCache.set(universeCacheKey, res.rows);
      setUniverseRowsByKey((prev) => ({
        ...prev,
        [universeCacheKey]: res.rows,
      }));
    });

    return () => {
      controller.abort();
    };
  }, [universeScope, universeCacheKey]);

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const activeBenchmarks = useMemo(() => {
    const base = provider === "yahoo" ? [...YAHOO_BENCHMARKS] : [...ILLUSTRATIVE_BENCHMARKS];
    return Array.from(new Set([...base, ...extraCurveTickers])).slice(0, 6);
  }, [provider, extraCurveTickers]);

  const curveQuickCandidates = useMemo(() => {
    const baseSet = new Set<string>(
      provider === "yahoo" ? [...YAHOO_BENCHMARKS] : [...ILLUSTRATIVE_BENCHMARKS]
    );
    const pool = [...customWatchlist, ...EXTRA_CURVE_CANDIDATES];
    const list: string[] = [];
    for (const raw of pool) {
      const t = raw.trim().toUpperCase();
      if (!t || baseSet.has(t) || list.includes(t)) continue;
      list.push(t);
      if (list.length >= 6) break;
    }
    return list;
  }, [provider, customWatchlist]);

  const toggleExtraCurveTicker = (ticker: string) => {
    setExtraCurveTickers((prev) => {
      if (prev.includes(ticker)) return prev.filter((t) => t !== ticker);
      if (prev.length >= 2) return [...prev.slice(1), ticker];
      return [...prev, ticker];
    });
  };

  const fetchKey = `${provider}|${chartRange}|${activeBenchmarks.join(",")}`;
  const isChartLoading = provider === "yahoo" && benchmarkHistState.key !== fetchKey;

  useEffect(() => {
    if (provider !== "yahoo") return;
    let cancelled = false;

    Promise.allSettled(
      activeBenchmarks.map((sym) => getHistory(sym, chartRange as HistoryRange))
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, MarketHistoryPoint[]> = {};
      results.forEach((res, idx) => {
        const sym = activeBenchmarks[idx];
        if (res.status === "fulfilled" && !res.value.isFallback) {
          next[sym] = res.value.points;
        } else {
          next[sym] = [];
        }
      });
      setBenchmarkHistState({ key: fetchKey, data: next });
    });

    return () => {
      cancelled = true;
    };
  }, [provider, chartRange, activeBenchmarks, fetchKey]);

  const effectiveHistoryMap = useMemo(() => {
    if (provider !== "yahoo") {
      const map: Record<string, MarketHistoryPoint[]> = {};
      for (const sym of activeBenchmarks) {
        map[sym] = getIllustrativeHistoryPoints(sym, chartRange as HistoryRange);
      }
      return map;
    }
    return benchmarkHistState.key === fetchKey ? benchmarkHistState.data : {};
  }, [provider, activeBenchmarks, chartRange, benchmarkHistState, fetchKey]);

  const normalizedBenchmarks = useMemo(
    () => normalizeComparisonHistories(effectiveHistoryMap, activeBenchmarks),
    [effectiveHistoryMap, activeBenchmarks]
  );

  useEffect(() => {
    if (!chartContainerRef.current || normalizedBenchmarks.length === 0) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const container = chartContainerRef.current;
    const chartHeight = compact ? 185 : 220;
    const chart = createChart(container, {
      width: container.clientWidth || 540,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#0B0E15" },
        textColor: "#94A3B8",
        fontFamily: "var(--font-sans), system-ui, sans-serif",
        fontSize: 11,
      },
      localization: {
        priceFormatter: (val: number) => formatPersen(val, 1, true),
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.045)", style: 2 },
        horzLines: { color: "rgba(255,255,255,0.045)", style: 2 },
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.07)" },
      timeScale: { borderColor: "rgba(255,255,255,0.07)", timeVisible: false },
      crosshair: { mode: CrosshairMode.Normal },
    });

    chartRef.current = chart;

    normalizedBenchmarks.forEach((seriesItem, idx) => {
      const line = chart.addSeries(LineSeries, {
        color: BENCHMARK_LINE_COLORS[idx % BENCHMARK_LINE_COLORS.length],
        lineWidth: 2,
        priceFormat: {
          type: "custom",
          formatter: (v: number) => formatPersen(v, 1, true),
        },
      });
      line.setData(
        seriesItem.points.map((p) => ({ time: p.time as Time, value: p.value }))
      );
    });

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      if (!entries[0]?.contentRect) return;
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0 && chartRef.current) {
        chartRef.current.applyOptions({ width: w, height: chartHeight });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [normalizedBenchmarks, compact, compactSubTab]);

  const rawStockPool = useMemo(
    () =>
      buildOverviewStockPool({
        customWatchlist,
        quotes,
        provider,
        watchlistNotes,
        universeScope,
        universeRows: activeUniverseRows,
      }),
    [customWatchlist, quotes, provider, watchlistNotes, universeScope, activeUniverseRows]
  );

  const stockPool = useMemo(() => {
    const basketTickers = getThematicBasketTickers(thematicBasket);
    if (!basketTickers) return rawStockPool;
    return rawStockPool.filter((item) => basketTickers.has(item.ticker));
  }, [rawStockPool, thematicBasket]);

  const sectorHeatmap = useMemo(() => buildSectorHeatmap(stockPool), [stockPool]);
  const sectorNames = useMemo(() => sectorHeatmap.map((s) => s.sector), [sectorHeatmap]);
  const effectiveSector =
    selectedSector !== "ALL" && sectorNames.includes(selectedSector)
      ? selectedSector
      : "ALL";
  const displayedSectors = useMemo(
    () =>
      effectiveSector === "ALL"
        ? sectorHeatmap
        : sectorHeatmap.filter((s) => s.sector === effectiveSector),
    [sectorHeatmap, effectiveSector]
  );

  const movers = useMemo(
    () => buildTopMovers(stockPool, moverMode, 10),
    [stockPool, moverMode]
  );
  const pulseSummary = useMemo(() => buildMarketPulseSummary(stockPool), [stockPool]);
  const todayWibKey = getJakartaDateKey(new Date());

  if (compact) {
    return (
      <div className="flex flex-col h-full space-y-2.5 text-xs font-sans">
        {/* Ringkasan Denyut BEI Compact */}
        <div className="grid grid-cols-3 gap-1.5">
          <div className="px-2.5 py-2 rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)]">
            <span className="text-[10px] text-slate-400 block">Naik / Turun</span>
            <div className="font-mono text-xs font-semibold tnum mt-0.5">
              <span className="text-[var(--term-bull)]">{pulseSummary.advancers}</span>
              <span className="text-slate-600 mx-1">/</span>
              <span className="text-[var(--term-bear)]">{pulseSummary.decliners}</span>
            </div>
          </div>
          <div className="px-2.5 py-2 rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)]">
            <span className="text-[10px] text-slate-400 block">Sektor Kuat</span>
            <span className="text-[11px] font-semibold text-slate-100 truncate block mt-0.5">
              {pulseSummary.strongestSector?.sector || "-"}
            </span>
          </div>
          <div className="px-2.5 py-2 rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)]">
            <span className="text-[10px] text-slate-400 block">Area Beli</span>
            <span className="font-mono text-xs font-semibold text-[var(--term-teal-bright)] tnum block mt-0.5">
              {pulseSummary.buyZoneCount} saham
            </span>
          </div>
        </div>

        {/* Sub-tab Compact BEI Overview */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="inline-flex bg-[var(--term-bg)] p-0.5 rounded-md border border-[var(--term-border)] text-[10.5px]">
            {(
              [
                { id: "heatmap", label: "Treemap BEI" },
                { id: "macro", label: "Makro→Sektor" },
                { id: "movers", label: "Penggerak" },
                { id: "catalysts", label: "Kalender" },
                { id: "benchmark", label: "Kurva" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCompactSubTab(tab.id)}
                className={`px-2 py-1 rounded transition ${
                  compactSubTab === tab.id
                    ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold border border-[#1E7B85]/50"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {compactSubTab === "heatmap" && (
            <div className="flex flex-wrap items-center gap-1">
              <div
                className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10px]"
                role="group"
                aria-label="Semesta saham treemap"
              >
                {UNIVERSE_SCOPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setUniverseScope(opt.id);
                      setSelectedSector("ALL");
                    }}
                    className={`px-1.5 py-0.5 rounded transition ${
                      universeScope === opt.id
                        ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10px]">
                <button
                  type="button"
                  onClick={() => setHeatmapViewMode("treemap")}
                  className={`px-1.5 py-0.5 rounded transition ${
                    heatmapViewMode === "treemap"
                      ? "bg-[var(--term-teal)] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  title="Tampilan Squarified Treemap Canvas 2D"
                >
                  Map
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapViewMode("grid")}
                  className={`px-1.5 py-0.5 rounded transition ${
                    heatmapViewMode === "grid"
                      ? "bg-[var(--term-teal)] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  title="Tampilan Grid Sektor"
                >
                  Grid
                </button>
              </div>
              {onOpenScreener && (
                <button
                  type="button"
                  onClick={onOpenScreener}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1E7B85]/20 hover:bg-[var(--term-teal)] border border-[#2DD4BF]/35 text-[var(--term-teal-bright)] hover:text-white text-[10px] font-medium transition"
                  title="Buka Screener Kuantitatif IDX30/LQ45"
                >
                  <SlidersHorizontal className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Screener</span>
                </button>
              )}
              {sectorNames.length > 1 && (
                <select
                  id="compact-overview-sector"
                  name="compactOverviewSector"
                  aria-label="Filter sektor heat map"
                  value={effectiveSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  className="max-w-[110px] px-1.5 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-[10px] text-slate-200 focus:outline-none focus:border-[var(--term-teal-bright)] truncate"
                >
                  <option value="ALL">Semua Sektor</option>
                  {sectorNames.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {/* Konten Sub-Tab Compact */}
        {compactSubTab === "heatmap" && (
          <div className="flex flex-wrap items-center gap-1 pb-0.5">
            <button
              type="button"
              onClick={() => setThematicBasket("ALL")}
              className={`px-1.5 py-0.5 rounded border text-[9.5px] transition ${
                thematicBasket === "ALL"
                  ? "bg-[var(--term-hover)] border-[#2DD4BF]/40 text-[var(--term-teal-bright)] font-semibold"
                  : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-400 hover:text-slate-200"
              }`}
            >
              Semua Tema
            </button>
            {IDX_THEMATIC_BASKETS.map((b) => {
              const isSelected = thematicBasket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setThematicBasket(isSelected ? "ALL" : b.id);
                    if (!isSelected && universeScope === "idx30") {
                      setUniverseScope("lq45");
                    }
                  }}
                  title={b.description}
                  className={`px-1.5 py-0.5 rounded border text-[9.5px] transition ${
                    isSelected
                      ? "bg-[var(--term-teal)] border-[var(--term-teal-bright)] text-white font-semibold"
                      : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:text-white"
                  }`}
                >
                  {b.shortLabel}
                </button>
              );
            })}
          </div>
        )}
        {compactSubTab === "heatmap" && (
          heatmapViewMode === "treemap" ? (
            <div className="flex-1 min-h-0">
              <SectorTreemapCanvas
                compact
                height={252}
                sectorGroups={displayedSectors}
                onSelectStock={onSelectStock}
              />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto terminal-scroll pr-0.5 space-y-2.5 max-h-[305px]">
              {displayedSectors.map((group) => (
                <div key={group.sector} className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-medium text-slate-300 truncate">{group.sector}</span>
                    <span
                      className={`font-mono tnum ${
                        group.avgChangePercent >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                      }`}
                    >
                      {formatPersen(group.avgChangePercent, 1, true)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {group.tiles.map((tile) => {
                      const style = getHeatmapTileStyle(tile.changePercent);
                      return (
                        <OverviewHoverLinkButton
                          key={tile.ticker}
                          ticker={tile.ticker}
                          onClick={() => onSelectStock(tile.ticker)}
                          className={`px-2 py-1.5 rounded-md border text-left transition ${style.bg} ${style.border}`}
                          title={`Buka ${tile.ticker} (${tile.name}) di Workstation Riset`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-white text-[11px]">
                              {tile.ticker}
                            </span>
                            {tile.targetStatus === "hit" && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[var(--term-bull)]"
                                title="Masuk Area Beli"
                              />
                            )}
                          </div>
                          <div className={`font-mono font-semibold text-[11px] tnum ${style.text}`}>
                            {formatPersen(tile.changePercent, 1, true)}
                          </div>
                          <div className="text-[9.5px] text-slate-300/80 font-mono tnum">
                            {formatRupiah(tile.price)}
                          </div>
                        </OverviewHoverLinkButton>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {compactSubTab === "macro" && (
          <div className="flex-1 overflow-y-auto terminal-scroll pr-0.5 max-h-[365px]">
            <MacroSensitivityMatrix
              compact
              macroTickers={macroTickers}
              provider={provider}
              onSelectStock={onSelectStock}
              customWatchlist={customWatchlist}
              quotes={quotes}
              corridorSnapshot={corridorSnapshot}
            />
          </div>
        )}

        {compactSubTab === "movers" && (
          <div className="flex-1 flex flex-col space-y-2 min-h-0">
            <div className="grid grid-cols-3 gap-1 bg-[var(--term-bg)] p-0.5 rounded-md border border-[var(--term-border)] text-[10.5px]">
              <button
                type="button"
                onClick={() => setMoverMode("gainers")}
                className={`py-1 rounded transition flex items-center justify-center space-x-1 ${
                  moverMode === "gainers"
                    ? "bg-[#22C55E]/20 text-[var(--term-bull)] font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                <span>Naik</span>
              </button>
              <button
                type="button"
                onClick={() => setMoverMode("losers")}
                className={`py-1 rounded transition flex items-center justify-center space-x-1 ${
                  moverMode === "losers"
                    ? "bg-[#EF4444]/20 text-[var(--term-bear)] font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <TrendingDown className="w-3 h-3" />
                <span>Turun</span>
              </button>
              <button
                type="button"
                onClick={() => setMoverMode("buy_zone")}
                className={`py-1 rounded transition flex items-center justify-center space-x-1 ${
                  moverMode === "buy_zone"
                    ? "bg-[var(--term-teal)] text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Target className="w-3 h-3" />
                <span>Area Beli</span>
              </button>
            </div>

            <div className="divide-y divide-[var(--term-border)] overflow-y-auto terminal-scroll max-h-[268px] rounded-lg border border-[var(--term-border)] bg-[var(--term-elevated)]">
              {movers.length === 0 ? (
                <div className="p-5 text-center text-slate-400 text-[11px]">
                  {moverMode === "buy_zone"
                    ? "Belum ada saham Watchlist di Area Beli / dekat target."
                    : "Belum ada data emiten tersedia."}
                </div>
              ) : (
                movers.slice(0, 8).map((m) => (
                  <OverviewHoverLinkButton
                    key={m.ticker}
                    ticker={m.ticker}
                    onClick={() => onSelectStock(m.ticker)}
                    linkedClassName="bg-[#2DD4BF]/[0.08] ring-1 ring-inset ring-[#2DD4BF]/45"
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-[var(--term-hover)] text-left transition"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-slate-100">{m.ticker}</span>
                      <span className="text-[10px] text-slate-400 truncate block">{m.name}</span>
                    </div>
                    <div className="text-right font-mono tnum shrink-0">
                      <div className="text-slate-200 font-medium">{formatNumber(m.price)}</div>
                      <div
                        className={`text-[10.5px] font-semibold ${
                          moverMode === "buy_zone"
                            ? m.targetStatus === "hit"
                              ? "text-[var(--term-bull)]"
                              : "text-amber-300"
                            : m.changePercent >= 0
                            ? "text-[var(--term-bull)]"
                            : "text-[var(--term-bear)]"
                        }`}
                      >
                        {moverMode === "buy_zone"
                          ? formatPersen(m.targetDiffPercent, 1, true)
                          : formatPersen(m.changePercent, 1, true)}
                      </div>
                    </div>
                  </OverviewHoverLinkButton>
                ))
              )}
            </div>
          </div>
        )}

        {compactSubTab === "catalysts" && (
          <div className="flex-1 min-h-0">
            <CatalystCalendarPanel
              compact
              provider={provider}
              customWatchlist={customWatchlist}
              liveNewsItems={liveNewsItems}
              onSelectStock={onSelectStock}
            />
          </div>
        )}

        {compactSubTab === "benchmark" && (
          <div className="flex-1 flex flex-col space-y-2 rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)] p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tnum">
                {normalizedBenchmarks.map((s, idx) => (
                  <span
                    key={s.ticker}
                    className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-[var(--term-surface)] border border-[var(--term-border)]"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          BENCHMARK_LINE_COLORS[idx % BENCHMARK_LINE_COLORS.length],
                      }}
                    />
                    <span className="text-slate-200 font-semibold">{s.ticker}</span>
                    <span
                      className={
                        s.totalReturnPct >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                      }
                    >
                      {formatPersen(s.totalReturnPct, 1, true)}
                    </span>
                  </span>
                ))}
              </div>
              <div className="flex items-center space-x-0.5 bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)]">
                {OVERVIEW_RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setChartRange(r)}
                    className={`px-1.5 py-0.5 rounded text-[10px] transition ${
                      chartRange === r
                        ? "bg-[var(--term-teal)] text-white font-medium"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {isChartLoading && normalizedBenchmarks.length === 0 ? (
              <div className="h-[185px] flex items-center justify-center text-slate-400 text-[11px]">
                Memuat kurva perbandingan indeks...
              </div>
            ) : normalizedBenchmarks.length === 0 ? (
              <div className="h-[185px] flex items-center justify-center text-slate-400 text-[11px]">
                Data historis indeks belum tersedia.
              </div>
            ) : (
              <div ref={chartContainerRef} className="w-full h-[185px]" />
            )}

            {curveQuickCandidates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[var(--term-border)] text-[9.5px] font-mono">
                <span className="text-slate-500 font-sans">Overlay BEI:</span>
                {curveQuickCandidates.map((t) => {
                  const isOn = extraCurveTickers.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleExtraCurveTicker(t)}
                      className={`px-1.5 py-0.2 rounded border transition ${
                        isOn
                          ? "bg-[var(--term-teal)] border-[var(--term-teal-bright)] text-white font-semibold"
                          : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:text-white"
                      }`}
                    >
                      {isOn ? `✓ ${t}` : `+ ${t}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs font-sans">
      {/* Baris Atas: Grafik Perbandingan Indeks/Makro (Kiri) + Denyut Pasar & Indikator Makro (Kanan) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Perbandingan Indeks & Komoditas */}
        <div className="xl:col-span-7 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg">
          <div className="px-4 py-3 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 flex items-center space-x-2">
                <Globe className="w-4 h-4 text-[var(--term-teal-bright)]" />
                <span>
                  {provider === "yahoo"
                    ? "Indeks & Komoditas Acuan (% Relatif)"
                    : "Kinerja IHSG & Wakil Sektor (% Relatif)"}
                </span>
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 font-mono text-[11px] tnum">
                {normalizedBenchmarks.map((s, idx) => (
                  <span
                    key={s.ticker}
                    className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[var(--term-surface)] border border-[var(--term-border)]"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor:
                          BENCHMARK_LINE_COLORS[idx % BENCHMARK_LINE_COLORS.length],
                      }}
                    />
                    <span className="text-slate-200 font-semibold">{s.ticker}</span>
                    <span
                      className={
                        s.totalReturnPct >= 0 ? "text-[#2EB886]" : "text-[#DC525F]"
                      }
                    >
                      {formatPersen(s.totalReturnPct, 1, true)}
                    </span>
                  </span>
                ))}
              </div>
              {curveQuickCandidates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-2 font-mono text-[10px]">
                  <span className="text-slate-400 font-sans">Tambah Saham BEI:</span>
                  {curveQuickCandidates.map((t) => {
                    const isOn = extraCurveTickers.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleExtraCurveTicker(t)}
                        className={`px-1.5 py-0.5 rounded border transition ${
                          isOn
                            ? "bg-[var(--term-teal)] border-[var(--term-teal-bright)] text-white font-semibold"
                            : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:text-white"
                        }`}
                      >
                        {isOn ? `✓ ${t}` : `+ ${t}`}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center space-x-1 bg-[var(--term-bg)] p-1 rounded-lg border border-[var(--term-border)]">
              {OVERVIEW_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChartRange(r)}
                  className={`px-2 py-1 rounded text-[11px] transition ${
                    chartRange === r
                      ? "bg-[var(--term-teal)] text-white font-medium"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 bg-[var(--term-surface)]">
            {isChartLoading && normalizedBenchmarks.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-slate-400">
                Memuat kurva perbandingan indeks &amp; komoditas...
              </div>
            ) : normalizedBenchmarks.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-slate-400">
                Data historis indeks belum tersedia untuk periode ini.
              </div>
            ) : (
              <div ref={chartContainerRef} className="w-full h-[220px]" />
            )}
          </div>
        </div>

        {/* Kartu Ringkasan Sinyal & Grid Indikator Makro (Pengganti World Map) */}
        <div className="xl:col-span-5 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg flex flex-col">
          <div className="px-4 py-3 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center space-x-2">
              <Activity className="w-4 h-4 text-[#2EB886]" />
              <span>Indikator Makro &amp; Denyut Pantauan</span>
            </h2>
            <span className="text-[11px] text-slate-400 font-mono tnum">
              {pulseSummary.totalStocks} emiten pantau
            </span>
          </div>

          <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
            {/* Ringkasan Luas Pasar & Area Beli */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg bg-[var(--term-surface)] border border-[var(--term-border)]">
                <span className="text-[10px] text-slate-400 block">Menguat / Turun</span>
                <div className="font-mono text-xs font-semibold tnum mt-0.5">
                  <span className="text-[#2EB886]">{pulseSummary.advancers}</span>
                  <span className="text-slate-500 mx-1">/</span>
                  <span className="text-[#DC525F]">{pulseSummary.decliners}</span>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--term-surface)] border border-[var(--term-border)]">
                <span className="text-[10px] text-slate-400 block">Sektor Terkuat</span>
                <span className="text-[11px] font-semibold text-slate-100 truncate block mt-0.5">
                  {pulseSummary.strongestSector?.sector || "-"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--term-surface)] border border-[var(--term-border)]">
                <span className="text-[10px] text-slate-400 block">Sinyal Area Beli</span>
                <span className="font-mono text-xs font-semibold text-[#2EB886] tnum block mt-0.5">
                  {pulseSummary.buyZoneCount} saham
                </span>
              </div>
            </div>

            {/* Grid 6 Indikator Makro */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {macroTickers.slice(0, 6).map((m) => (
                <div
                  key={m.symbol}
                  className="p-2.5 rounded-lg bg-[#0A0E16] border border-[#182030] space-y-0.5"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-mono font-semibold text-slate-300">{m.symbol}</span>
                    <span
                      className={`font-mono tnum ${
                        m.isPositive ? "text-[#2EB886]" : "text-[#DC525F]"
                      }`}
                    >
                      {formatPersen(m.change, 2, true)}
                    </span>
                  </div>
                  <div className="font-mono font-bold text-slate-100 text-xs tnum truncate">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Baris Bawah: 3 Panel Sejajar (Heat Map Sektor | Berita Teratas | Top Movers) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* 1. Heat Map Sektor (Squarified Treemap Canvas 2D + Grid Toggle) */}
        <div className="lg:col-span-5 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-200 flex items-center space-x-1.5">
              <Flame className="w-3.5 h-3.5 text-[var(--term-amber)]" />
              <span>
                Treemap Sektor{" "}
                {universeScope === "idx30"
                  ? "IDX30"
                  : universeScope === "lq45"
                  ? "LQ45"
                  : "Pantauan"}
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {IDX_THEMATIC_BASKETS.map((b) => {
                const isSelected = thematicBasket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setThematicBasket(isSelected ? "ALL" : b.id);
                      if (!isSelected && universeScope === "idx30") {
                        setUniverseScope("lq45");
                      }
                    }}
                    title={b.description}
                    className={`px-1.5 py-0.5 rounded border text-[10px] transition ${
                      isSelected
                        ? "bg-[var(--term-teal)] border-[var(--term-teal-bright)] text-white font-semibold"
                        : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:text-white"
                    }`}
                  >
                    {b.shortLabel}
                  </button>
                );
              })}
              <div
                className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10.5px]"
                role="group"
                aria-label="Semesta saham treemap"
              >
                {UNIVERSE_SCOPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setUniverseScope(opt.id);
                      setSelectedSector("ALL");
                    }}
                    className={`px-2 py-0.5 rounded transition ${
                      universeScope === opt.id
                        ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {onOpenScreener && (
                <button
                  type="button"
                  onClick={onOpenScreener}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E7B85]/20 hover:bg-[var(--term-teal)] border border-[#2DD4BF]/35 text-[var(--term-teal-bright)] hover:text-white text-[10.5px] font-medium transition"
                >
                  <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                  <span>Screener BEI</span>
                </button>
              )}
              <div className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setHeatmapViewMode("treemap")}
                  className={`px-2 py-0.5 rounded transition ${
                    heatmapViewMode === "treemap"
                      ? "bg-[var(--term-teal)] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Treemap
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapViewMode("grid")}
                  className={`px-2 py-0.5 rounded transition inline-flex items-center gap-1 ${
                    heatmapViewMode === "grid"
                      ? "bg-[var(--term-teal)] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                  <span>Grid</span>
                </button>
              </div>
              {sectorNames.length > 1 && (
                <select
                  id="overview-sector-filter"
                  name="overviewSectorFilter"
                  aria-label="Filter sektor heat map"
                  value={effectiveSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  className="max-w-[130px] px-2 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-[11px] text-slate-200 focus:outline-none focus:border-[#1E7B85] truncate"
                >
                  <option value="ALL">Semua Sektor</option>
                  {sectorNames.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="p-3 flex-1">
            {displayedSectors.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                Belum ada data emiten yang dimuat.
              </div>
            ) : heatmapViewMode === "treemap" ? (
              <SectorTreemapCanvas
                height={360}
                sectorGroups={displayedSectors}
                onSelectStock={onSelectStock}
              />
            ) : (
              <div className="space-y-3 overflow-y-auto terminal-scroll max-h-[395px]">
                {displayedSectors.map((group) => (
                  <div key={group.sector} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-300 truncate">{group.sector}</span>
                      <span
                        className={`font-mono tnum ${
                          group.avgChangePercent >= 0 ? "text-[#2EB886]" : "text-[#DC525F]"
                        }`}
                      >
                        {formatPersen(group.avgChangePercent, 1, true)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {group.tiles.map((tile) => {
                        const style = getHeatmapTileStyle(tile.changePercent);
                        return (
                          <OverviewHoverLinkButton
                            key={tile.ticker}
                            ticker={tile.ticker}
                            onClick={() => onSelectStock(tile.ticker)}
                            className={`p-2 rounded-lg border text-left transition ${style.bg} ${style.border}`}
                            title={`Buka ${tile.ticker} (${tile.name}) di Riset Saham`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono font-bold text-white text-xs">
                                {tile.ticker}
                              </span>
                              {tile.targetStatus === "hit" && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[#2EB886]"
                                  title="Masuk Area Beli"
                                />
                              )}
                            </div>
                            <div className={`font-mono font-semibold text-xs tnum mt-0.5 ${style.text}`}>
                              {formatPersen(tile.changePercent, 1, true)}
                            </div>
                            <div className="text-[10px] text-slate-300/80 font-mono tnum">
                              {formatRupiah(tile.price)}
                            </div>
                          </OverviewHoverLinkButton>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 2. Berita Teratas (RSS Live) */}
        <div className="lg:col-span-4 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex items-center justify-between">
            <span className="font-semibold text-slate-200 flex items-center space-x-1.5">
              <Newspaper className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" />
              <span>Berita Pasar Teratas</span>
            </span>
            {onSwitchToNews && (
              <button
                type="button"
                onClick={onSwitchToNews}
                className="text-[11px] text-[var(--term-teal-bright)] hover:underline"
              >
                Buka Semua →
              </button>
            )}
          </div>

          <div className="divide-y divide-[#1A2230]/80 flex-1 overflow-y-auto terminal-scroll max-h-[420px]">
            {liveNewsItems.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                {provider === "yahoo"
                  ? "Memuat berita pasar modal terkini..."
                  : "Aktifkan provider Live (Yahoo + RSS) untuk berita bursa terkini."}
              </div>
            ) : (
              liveNewsItems.slice(0, 7).map((item) => (
                <div key={item.id} className="p-3 hover:bg-[#151C2A]/70 transition space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="text-[var(--term-teal-bright)] font-medium truncate">
                      {item.publisher} &bull; {formatNewsCategoryLabel(item.category)}
                    </span>
                    <span className="shrink-0">
                      {formatNewsTimestamp(item.publishedAt, item.publishedWib, todayWibKey, true)}
                    </span>
                  </div>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-xs font-medium text-slate-100 hover:text-[var(--term-teal-bright)] line-clamp-2 leading-snug"
                  >
                    {item.title}
                  </a>
                  {item.tickers.length > 0 && (
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                        {item.tickers.slice(0, 3).map((t) => (
                          <OverviewHoverLinkButton
                            key={t}
                            ticker={t}
                            onClick={() => onSelectStock(t)}
                            linkedClassName="border-[var(--term-teal-bright)] bg-[var(--term-teal)] text-white"
                            className="px-1.5 py-0.2 rounded bg-[var(--term-hover)] hover:bg-[var(--term-teal)] text-slate-300 hover:text-white border border-[var(--term-border-strong)] transition"
                          >
                            {t}
                          </OverviewHoverLinkButton>
                        ))}
                      </div>
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-slate-400 hover:text-slate-200 inline-flex items-center space-x-1"
                      >
                        <span>Baca</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* 3. Top Movers (Kurasi + Watchlist) */}
        <div className="lg:col-span-3 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] space-y-2">
            <span className="font-semibold text-slate-200 flex items-center space-x-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#2EB886]" />
              <span>Penggerak Pantauan</span>
            </span>
            <div className="grid grid-cols-3 gap-1 bg-[var(--term-bg)] p-0.5 rounded-lg border border-[var(--term-border)] text-[11px]">
              <button
                type="button"
                onClick={() => setMoverMode("gainers")}
                className={`py-1 rounded-md transition flex items-center justify-center space-x-1 ${
                  moverMode === "gainers"
                    ? "bg-[#2EB886]/20 text-[#2EB886] font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                <span>Naik</span>
              </button>
              <button
                type="button"
                onClick={() => setMoverMode("losers")}
                className={`py-1 rounded-md transition flex items-center justify-center space-x-1 ${
                  moverMode === "losers"
                    ? "bg-[#DC525F]/20 text-[#DC525F] font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <TrendingDown className="w-3 h-3" />
                <span>Turun</span>
              </button>
              <button
                type="button"
                onClick={() => setMoverMode("buy_zone")}
                className={`py-1 rounded-md transition flex items-center justify-center space-x-1 ${
                  moverMode === "buy_zone"
                    ? "bg-[var(--term-teal)] text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Target className="w-3 h-3" />
                <span>Beli</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#1A2230]/80 flex-1 overflow-y-auto terminal-scroll max-h-[420px]">
            {movers.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                {moverMode === "buy_zone"
                  ? "Belum ada saham Watchlist di Area Beli / dekat target."
                  : "Belum ada data emiten tersedia."}
              </div>
            ) : (
              movers.map((m) => (
                <OverviewHoverLinkButton
                  key={m.ticker}
                  ticker={m.ticker}
                  onClick={() => onSelectStock(m.ticker)}
                  linkedClassName="bg-[#2DD4BF]/[0.08] ring-1 ring-inset ring-[#2DD4BF]/45"
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-[var(--term-hover)] text-left transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center space-x-1.5">
                      <span className="font-mono font-bold text-slate-100">{m.ticker}</span>
                      {m.targetStatus === "hit" && (
                        <span className="text-[9px] px-1 rounded bg-[#2EB886]/20 text-[#2EB886] font-mono">
                          Beli
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 truncate block">{m.name}</span>
                  </div>
                  <div className="text-right font-mono tnum shrink-0">
                    <div className="text-slate-200 font-medium">{formatNumber(m.price)}</div>
                    <div
                      className={`text-[11px] font-semibold ${
                        moverMode === "buy_zone"
                          ? m.targetStatus === "hit"
                            ? "text-[#2EB886]"
                            : "text-amber-300"
                          : m.changePercent >= 0
                          ? "text-[#2EB886]"
                          : "text-[#DC525F]"
                      }`}
                    >
                      {moverMode === "buy_zone"
                        ? formatPersen(m.targetDiffPercent, 1, true)
                        : formatPersen(m.changePercent, 1, true)}
                    </div>
                  </div>
                </OverviewHoverLinkButton>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Baris Kuantitatif: Kalender Katalis IDX + Matriks Transmisi Makro Global -> Sektor BEI */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-5 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg flex flex-col">
          <div className="px-4 py-2.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-100 flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-[var(--term-teal-bright)]" />
              <span>Kalender Aksi Korporasi &amp; Katalis</span>
            </h2>
            <span className="text-[10.5px] text-slate-400">
              Dividen, RUPS &amp; Rilis Laba
            </span>
          </div>
          <div className="p-3.5 flex-1">
            <CatalystCalendarPanel
              provider={provider}
              customWatchlist={customWatchlist}
              liveNewsItems={liveNewsItems}
              onSelectStock={onSelectStock}
            />
          </div>
        </div>

        <div className="xl:col-span-7 bg-[var(--term-surface)] border border-[var(--term-border)] rounded-xl overflow-hidden shadow-lg flex flex-col">
          <div className="px-4 py-2.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-100 flex items-center space-x-2">
              <Compass className="w-4 h-4 text-[var(--term-teal-bright)]" />
              <span>Matriks Transmisi Makro &rarr; Sektor BEI</span>
            </h2>
            <span className="text-[10.5px] text-slate-400">
              Klik atau arahkan kursor ke sel matriks untuk membaca mekanisme dampak makro
            </span>
          </div>
          <div className="p-3.5 flex-1">
            <MacroSensitivityMatrix
              macroTickers={macroTickers}
              provider={provider}
              onSelectStock={onSelectStock}
              customWatchlist={customWatchlist}
              quotes={quotes}
              corridorSnapshot={corridorSnapshot}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
