"use client";

import React, { useCallback, useEffect, useRef, useState, useMemo, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import {
  createChart,
  LineSeries,
  CandlestickSeries,
  HistogramSeries,
  createSeriesMarkers,
  ColorType,
  CrosshairMode,
  LineStyle,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  Time,
  TickMarkType,
  SeriesMarker,
} from "lightweight-charts";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { useHoveredTicker } from "./TerminalHoverLinkContext";
import { SPRING_SNAP } from "./terminalMotion";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  MarketHistoryPoint,
  HistoryRange,
  HISTORY_RANGES,
  MarketProvider,
  MarketQuote,
} from "@/lib/market-data";
import { normalizeComparisonHistories } from "@/lib/compare";
import { STOCKS_DATA } from "@/data/stocksData";
import { computeLiveCandleBar } from "@/lib/live-candle";
import {
  getChartPrefsServerSnapshot,
  parseChartPreferencesJson,
  readChartPrefsStorageSnapshot,
  subscribeChartPrefsStorage,
  updateChartPreferencesStorage,
} from "@/lib/chart-prefs";
import {
  formatNumber,
  formatDesimal,
  formatRupiah,
  formatPersen,
  formatCompactVolume,
} from "@/lib/format";
import {
  buildChartEventMarkers,
  computeBollingerBands,
  computeEMA,
  computeMACD,
  computeRSI,
  computeVisibleVolumeProfile,
  type ChartMarkerCatalystInput,
  type ChartMarkerNewsInput,
  type MacdPoint,
} from "@/lib/technical-indicators";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import { IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "@/lib/trading-tools";
import {
  AlertCircle,
  AlertTriangle,
  BarChart2,
  Cloud,
  Crosshair,
  GitCompareArrows,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";

const OVERLAY_LINE_COLORS = ["#F59E0B", "#A855F7", "#38BDF8"] as const;

interface LightweightPriceChartProps {
  ticker?: string;
  points: MarketHistoryPoint[];
  timeframe: HistoryRange;
  onTimeframeChange: (tf: HistoryRange) => void;
  provider: MarketProvider;
  isFallback?: boolean;
  isLoading?: boolean;
  currentPrice?: number;
  quoteOpen?: number;
  quoteDayHigh?: number;
  quoteDayLow?: number;
  marketState?: "OPEN" | "CLOSED";
  changePercent?: number;
  lastUpdated?: string;
  fairValuePrice?: number;
  targetBuyPrice?: number;
  catalystEvents?: ChartMarkerCatalystInput[];
  liveNewsItems?: ChartMarkerNewsInput[];
  error?: string | null;
  onRetry?: () => void;
  onApplyTradeSetup?: (setup: TimeMachineTradeSetup) => void;
  customWatchlist?: string[];
  hoverPreviewQuotes?: Record<string, MarketQuote>;
  onSelectTicker?: (ticker: string) => void;
}

interface ChartHoverLinkBannerProps {
  activeTicker: string;
  hoverPreviewQuotes?: Record<string, MarketQuote>;
  onSelectTicker?: (ticker: string) => void;
}

const ChartHoverLinkBanner: React.FC<ChartHoverLinkBannerProps> = ({
  activeTicker,
  hoverPreviewQuotes,
  onSelectTicker,
}) => {
  const hoveredTicker = useHoveredTicker();
  if (!hoveredTicker || hoveredTicker === activeTicker.trim().toUpperCase()) {
    return null;
  }
  const previewQuote = hoverPreviewQuotes?.[hoveredTicker];
  const curated = STOCKS_DATA.find((s) => s.ticker === hoveredTicker);
  const price =
    previewQuote && previewQuote.price > 0
      ? previewQuote.price
      : curated?.currentPrice ?? 0;
  const changePct =
    previewQuote && previewQuote.price > 0
      ? previewQuote.changePercent
      : curated?.change1D ?? 0;
  const isUp = changePct >= 0;

  return (
    <button
      type="button"
      onClick={() => onSelectTicker?.(hoveredTicker)}
      className="absolute top-2 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border border-[var(--term-border-focus)] bg-[var(--term-surface)]/95 hover:bg-[var(--term-hover)] text-[11px] font-mono tnum shadow-lg transition-colors backdrop-blur-[4px] whitespace-nowrap"
    >
      <span
        className="w-1.5 h-1.5 rounded-full bg-[var(--term-teal-bright)]"
        aria-hidden="true"
      />
      <span className="font-bold text-[var(--term-ink)]">{hoveredTicker}</span>
      {price > 0 && (
        <>
          <span className="text-slate-300">{formatRupiah(price)}</span>
          <span className={isUp ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"}>
            {formatPersen(changePct, 1, true)}
          </span>
        </>
      )}
      {onSelectTicker && (
        <span className="font-sans text-[10px] text-[var(--term-teal-bright)]">
          Lihat →
        </span>
      )}
    </button>
  );
};

function computeSMA(points: MarketHistoryPoint[], period: number): { time: Time; value: number }[] {
  if (points.length < period) return [];
  const res: { time: Time; value: number }[] = [];
  let rollingSum = 0;

  for (let i = 0; i < points.length; i++) {
    rollingSum += points[i].close;
    if (i >= period) {
      rollingSum -= points[i - period].close;
    }
    if (i >= period - 1) {
      res.push({
        time: points[i].time as Time,
        value: rollingSum / period,
      });
    }
  }
  return res;
}

export const LightweightPriceChart: React.FC<LightweightPriceChartProps> = ({
  ticker = "",
  points,
  timeframe,
  onTimeframeChange,
  provider,
  isFallback = false,
  isLoading = false,
  currentPrice,
  quoteOpen,
  quoteDayHigh,
  quoteDayLow,
  marketState,
  lastUpdated,
  fairValuePrice,
  targetBuyPrice,
  catalystEvents = [],
  liveNewsItems = [],
  error,
  onRetry,
  onApplyTradeSetup,
  customWatchlist = [],
  hoverPreviewQuotes,
  onSelectTicker,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const vpCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<"Line"> | ISeriesApi<"Candlestick"> | null>(null);
  const overlaySeriesRefs = useRef<ISeriesApi<"Line">[]>([]);
  const customPriceLinesRef = useRef<IPriceLine[]>([]);
  const referencePriceLinesRef = useRef<IPriceLine[]>([]);
  const pocPriceLineRef = useRef<{ line: IPriceLine; price: number } | null>(null);
  const vpRafRef = useRef<number | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ma20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ma50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbUpperSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbMiddleSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbLowerSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdLineSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdSignalSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdHistSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersApiRef = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null);
  const mainSeriesModeRef = useRef<"candle" | "line">("line");
  const activeViewKeyRef = useRef<string>("");
  const activeStructureKeyRef = useRef<string>("");
  const savedLogicalRangeRef = useRef<{
    viewKey: string;
    range: { from: number; to: number } | null;
  }>({ viewKey: "", range: null });
  const pointByTimeRef = useRef<Map<string, MarketHistoryPoint>>(new Map());

  // Persistent Horizontal S/R Drawings (Cloud when authenticated, localStorage when Guest)
  const {
    isAuthenticated,
    syncStatus,
    chartDrawings,
    addChartDrawing,
    removeChartDrawing,
    clearChartDrawings,
  } = useUserCloudData();
  const tickerDrawings = useMemo(() => {
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) return [];
    return chartDrawings[cleanTicker] ?? [];
  }, [chartDrawings, ticker]);

  const [drawMode, setDrawMode] = useState<"none" | "sr" | "setup">("none");
  const [draftSetupState, setDraftSetupState] = useState<{
    ticker: string;
    entry?: number;
    sl?: number;
    tp?: number;
  }>({ ticker: "" });
  const activeDraftSetup = useMemo(
    () =>
      draftSetupState.ticker === ticker
        ? draftSetupState
        : { ticker, entry: undefined, sl: undefined, tp: undefined },
    [draftSetupState, ticker]
  );

  const drawModeRef = useRef(drawMode);
  const tickerRef = useRef(ticker);
  const currentPriceRef = useRef(currentPrice);
  const draftSetupRef = useRef(activeDraftSetup);
  const addChartDrawingRef = useRef(addChartDrawing);
  useEffect(() => {
    drawModeRef.current = drawMode;
    tickerRef.current = ticker;
    currentPriceRef.current = currentPrice;
    draftSetupRef.current = activeDraftSetup;
    addChartDrawingRef.current = addChartDrawing;
  }, [drawMode, ticker, currentPrice, activeDraftSetup, addChartDrawing]);

  useEffect(() => {
    if (drawMode === "none") return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawMode("none");
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [drawMode]);

  const chartPrefsJson = useSyncExternalStore(
    subscribeChartPrefsStorage,
    readChartPrefsStorageSnapshot,
    getChartPrefsServerSnapshot
  );
  const chartPrefs = useMemo(
    () => parseChartPreferencesJson(chartPrefsJson),
    [chartPrefsJson]
  );
  const {
    chartType,
    showVolume,
    showMa20,
    showMa50,
    showEma20,
    showBollinger,
    showRsi,
    showMacd,
    showFairValue,
    showTargetBuy,
    showCatalystMarkers,
    showVolumeProfile,
  } = chartPrefs;
  const [vpSummary, setVpSummary] = useState<{
    pocPrice: number;
    vahPrice: number;
    valPrice: number;
  } | null>(null);
  const isWeeklyTimeframe = timeframe === "5Th" || timeframe === "Semua";
  const canCompareOverlay = timeframe !== "15m" && Boolean(ticker);
  const [overlayTickers, setOverlayTickers] = useState<string[]>([]);
  const [isOverlayStripOpen, setIsOverlayStripOpen] = useState(false);
  const [customOverlayInput, setCustomOverlayInput] = useState("");
  const [overlayHistoryState, setOverlayHistoryState] = useState<{
    key: string;
    data: Record<string, MarketHistoryPoint[]>;
  }>({ key: "", data: {} });
  const [isExpanded, setIsExpanded] = useState(false);
  const [hoverData, setHoverData] = useState<{
    time: string | number;
    close: number;
    open?: number;
    high?: number;
    low?: number;
    volume?: number;
    dividend?: number;
  } | null>(null);

  // Cek apakah data memiliki variasi OHLC asli (bukan ilustrasi flat)
  const hasValidOHLC = useMemo(() => {
    return points.some((p) => p.open !== p.close || p.high !== p.low);
  }, [points]);

  // Siapkan data yang terurut menaik berdasarkan time (syarat mutlak lightweight-charts)
  const sortedPoints = useMemo(() => {
    const list = [...points];
    list.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    // Hilangkan duplikasi waktu/tanggal jika ada
    const unique: MarketHistoryPoint[] = [];
    const seen = new Set<string>();
    for (const p of list) {
      const key = String(p.time);
      if (!seen.has(key)) {
        seen.add(key);
        unique.push({ ...p });
      }
    }
    return unique;
  }, [points]);

  const hasValidVolume = useMemo(() => {
    return hasValidOHLC && sortedPoints.some((p) => p.volume > 0);
  }, [hasValidOHLC, sortedPoints]);

  const pointByTime = useMemo(() => {
    const map = new Map<string, MarketHistoryPoint>();
    for (const p of sortedPoints) {
      map.set(String(p.time), p);
    }
    return map;
  }, [sortedPoints]);

  const liveBarUpdate = useMemo(() => {
    if (provider !== "yahoo" || isFallback || !currentPrice || currentPrice <= 0) {
      return null;
    }
    return computeLiveCandleBar({
      points: sortedPoints,
      timeframe,
      liveQuote: {
        price: currentPrice,
        open: quoteOpen,
        dayHigh: quoteDayHigh,
        dayLow: quoteDayLow,
        marketState,
        isFallback,
      },
    });
  }, [
    sortedPoints,
    timeframe,
    currentPrice,
    quoteOpen,
    quoteDayHigh,
    quoteDayLow,
    marketState,
    provider,
    isFallback,
  ]);

  const ema20Points = useMemo(() => computeEMA(sortedPoints, 20), [sortedPoints]);
  const bbPoints = useMemo(() => computeBollingerBands(sortedPoints, 20, 2), [sortedPoints]);
  const rsiPoints = useMemo(() => computeRSI(sortedPoints, 14), [sortedPoints]);
  const macdPoints = useMemo(() => computeMACD(sortedPoints, 12, 26, 9), [sortedPoints]);
  const rsiByTime = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rsiPoints) {
      map.set(String(p.time), p.value);
    }
    return map;
  }, [rsiPoints]);
  const macdByTime = useMemo(() => {
    const map = new Map<string, MacdPoint>();
    for (const p of macdPoints) {
      map.set(String(p.time), p);
    }
    return map;
  }, [macdPoints]);
  const chartEventMarkers = useMemo(() => {
    if (!showCatalystMarkers) return [];
    return buildChartEventMarkers(sortedPoints, catalystEvents, liveNewsItems);
  }, [showCatalystMarkers, sortedPoints, catalystEvents, liveNewsItems]);
  const markerMapByTime = useMemo(
    () => new Map(chartEventMarkers.map((m) => [String(m.time), m])),
    [chartEventMarkers]
  );
  const hasRsiPane = showRsi && rsiPoints.length > 0;
  const hasMacdPane = showMacd && macdPoints.length > 0;
  const oscillatorCount = (hasRsiPane ? 1 : 0) + (hasMacdPane ? 1 : 0);

  const activeOverlayTickers = useMemo(
    () =>
      canCompareOverlay
        ? overlayTickers
            .map((t) => t.trim().toUpperCase())
            .filter((t) => t.length > 0 && t !== ticker.trim().toUpperCase())
            .slice(0, 3)
        : [],
    [canCompareOverlay, overlayTickers, ticker]
  );

  const overlayFetchKey = `${provider}|${timeframe}|${activeOverlayTickers.join(",")}`;
  const isOverlayLoading =
    provider === "yahoo" &&
    activeOverlayTickers.length > 0 &&
    overlayHistoryState.key !== overlayFetchKey;

  useEffect(() => {
    if (provider !== "yahoo" || activeOverlayTickers.length === 0 || !canCompareOverlay) {
      return;
    }
    let cancelled = false;
    Promise.allSettled(
      activeOverlayTickers.map((sym) => getHistory(sym, timeframe))
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, MarketHistoryPoint[]> = {};
      results.forEach((res, idx) => {
        const sym = activeOverlayTickers[idx];
        if (res.status === "fulfilled" && res.value.points.length > 0) {
          next[sym] = res.value.points;
        }
      });
      setOverlayHistoryState({ key: overlayFetchKey, data: next });
    });
    return () => {
      cancelled = true;
    };
  }, [provider, timeframe, activeOverlayTickers, canCompareOverlay, overlayFetchKey]);

  const normalizedOverlaySeries = useMemo(() => {
    if (!canCompareOverlay || activeOverlayTickers.length === 0 || sortedPoints.length < 2) {
      return [];
    }
    const historyMap: Record<string, MarketHistoryPoint[]> = {
      [ticker]: sortedPoints,
    };
    if (provider === "yahoo") {
      const loaded = overlayHistoryState.key === overlayFetchKey ? overlayHistoryState.data : {};
      for (const sym of activeOverlayTickers) {
        if (loaded[sym]) historyMap[sym] = loaded[sym];
      }
    } else {
      for (const sym of activeOverlayTickers) {
        const pts = getIllustrativeHistoryPoints(sym, timeframe);
        if (pts.length > 0) historyMap[sym] = pts;
      }
    }
    return normalizeComparisonHistories(historyMap, [ticker, ...activeOverlayTickers]);
  }, [
    canCompareOverlay,
    activeOverlayTickers,
    sortedPoints,
    ticker,
    provider,
    overlayHistoryState,
    overlayFetchKey,
    timeframe,
  ]);

  const isComparisonMode =
    canCompareOverlay && activeOverlayTickers.length > 0 && normalizedOverlaySeries.length >= 1;

  const overlayReturnByTickerAndTime = useMemo(() => {
    const outer = new Map<string, Map<string, number>>();
    for (const s of normalizedOverlaySeries) {
      const inner = new Map<string, number>();
      for (const pt of s.points) {
        inner.set(pt.time, pt.value);
      }
      outer.set(s.ticker, inner);
    }
    return outer;
  }, [normalizedOverlaySeries]);

  const quickOverlayCandidates = useMemo(() => {
    const upperActive = ticker.trim().toUpperCase();
    const candidates = ["IHSG", ...customWatchlist, ...STOCKS_DATA.slice(0, 6).map((s) => s.ticker)];
    const unique: string[] = [];
    for (const raw of candidates) {
      const clean = raw.trim().toUpperCase();
      if (!clean || clean === upperActive || unique.includes(clean)) continue;
      unique.push(clean);
      if (unique.length >= 8) break;
    }
    return unique;
  }, [ticker, customWatchlist]);

  const toggleOverlayTicker = (rawSym: string) => {
    const sym = rawSym.trim().toUpperCase();
    if (!sym || sym === ticker.trim().toUpperCase()) return;
    setOverlayTickers((prev) => {
      if (prev.includes(sym)) return prev.filter((item) => item !== sym);
      if (prev.length >= 3) return [...prev.slice(1), sym];
      return [...prev, sym];
    });
  };

  const handleAddCustomOverlay = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customOverlayInput.trim().toUpperCase();
    if (!clean || clean === ticker.trim().toUpperCase()) return;
    if (clean !== "IHSG" && !/^[A-Z]{4}$/.test(clean)) return;
    setOverlayTickers((prev) => {
      if (prev.includes(clean)) return prev;
      if (prev.length >= 3) return [...prev.slice(1), clean];
      return [...prev, clean];
    });
    setCustomOverlayInput("");
  };

  // Pemeriksaan konsistensi harga antara bar terakhir riwayat dan quote live di header
  const priceConsistency = useMemo(() => {
    if (!currentPrice || currentPrice <= 0 || sortedPoints.length === 0) {
      return { isConsistent: true, isNoticeable: false, diffPct: 0, lastClose: 0 };
    }
    const lastClose = sortedPoints[sortedPoints.length - 1].close;
    if (!lastClose || lastClose <= 0) {
      return { isConsistent: true, isNoticeable: false, diffPct: 0, lastClose: 0 };
    }
    const diffPct = Math.abs((lastClose - currentPrice) / currentPrice) * 100;
    const isSevereMismatch = diffPct > 20; // Selisih ekstrem (misal data ilustrasi 10.450 vs live 5.800)
    const isNoticeableMismatch = diffPct > 5;

    return {
      isConsistent: !isSevereMismatch,
      isNoticeable: isNoticeableMismatch,
      diffPct,
      lastClose,
    };
  }, [currentPrice, sortedPoints]);

  // Unmount cleanup untuk instance Lightweight Charts & ResizeObserver
  useEffect(() => {
    return () => {
      if (vpRafRef.current !== null) {
        cancelAnimationFrame(vpRafRef.current);
        vpRafRef.current = null;
      }
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      customPriceLinesRef.current = [];
      referencePriceLinesRef.current = [];
      pocPriceLineRef.current = null;
      overlaySeriesRefs.current = [];
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ma20SeriesRef.current = null;
      ma50SeriesRef.current = null;
      ema20SeriesRef.current = null;
      bbUpperSeriesRef.current = null;
      bbMiddleSeriesRef.current = null;
      bbLowerSeriesRef.current = null;
      rsiSeriesRef.current = null;
      macdLineSeriesRef.current = null;
      macdSignalSeriesRef.current = null;
      macdHistSeriesRef.current = null;
      markersApiRef.current = null;
      activeStructureKeyRef.current = "";
      activeViewKeyRef.current = "";
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, []);

  const sortedPointsRef = useRef<MarketHistoryPoint[]>(sortedPoints);
  const showVolumeProfileRef = useRef<boolean>(showVolumeProfile);
  const isComparisonModeRef = useRef<boolean>(isComparisonMode);
  useEffect(() => {
    sortedPointsRef.current = sortedPoints;
    showVolumeProfileRef.current = showVolumeProfile;
    isComparisonModeRef.current = isComparisonMode;
  }, [sortedPoints, showVolumeProfile, isComparisonMode]);

  const drawVolumeProfileNow = useCallback(() => {
    const canvas = vpCanvasRef.current;
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    const container = containerRef.current;

    if (!canvas) return;
    const cssW = container?.clientWidth || canvas.clientWidth || 0;
    const cssH = container?.clientHeight || canvas.clientHeight || 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cssW > 0 && cssH > 0) {
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const clearPocLine = () => {
      if (pocPriceLineRef.current && mainSeriesRef.current) {
        try {
          mainSeriesRef.current.removePriceLine(pocPriceLineRef.current.line);
        } catch {
          // Abaikan jika series baru dibangun ulang
        }
      }
      pocPriceLineRef.current = null;
    };

    if (
      !showVolumeProfileRef.current ||
      isComparisonModeRef.current ||
      !chart ||
      !series ||
      cssW <= 0 ||
      cssH <= 0 ||
      sortedPointsRef.current.length === 0
    ) {
      clearPocLine();
      setVpSummary((prev) => (prev === null ? prev : null));
      return;
    }

    const pts = sortedPointsRef.current;
    const logicalRange = chart.timeScale().getVisibleLogicalRange();
    const fromIdx = logicalRange ? Math.max(0, Math.floor(logicalRange.from)) : 0;
    const toIdx = logicalRange
      ? Math.min(pts.length - 1, Math.ceil(logicalRange.to))
      : pts.length - 1;
    const visibleSlice =
      fromIdx <= toIdx ? pts.slice(fromIdx, toIdx + 1) : pts;

    const vp = computeVisibleVolumeProfile(visibleSlice, 24);
    if (!vp || vp.maxBinVolume <= 0) {
      clearPocLine();
      setVpSummary((prev) => (prev === null ? prev : null));
      return;
    }

    if (!pocPriceLineRef.current || Math.abs(pocPriceLineRef.current.price - vp.pocPrice) > 0.01) {
      clearPocLine();
      pocPriceLineRef.current = {
        price: vp.pocPrice,
        line: series.createPriceLine({
          price: vp.pocPrice,
          color: "#F59E0B",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "POC",
        }),
      };
    }

    const rightGutterPx = 64;
    const stripWidth = Math.min(92, Math.max(36, cssW * 0.14));
    const anchorRight = Math.max(stripWidth + 8, cssW - rightGutterPx);

    for (const bin of vp.bins) {
      const yHigh = series.priceToCoordinate(bin.priceHigh);
      const yLow = series.priceToCoordinate(bin.priceLow);
      if (yHigh === null || yLow === null || !Number.isFinite(yHigh) || !Number.isFinite(yLow)) {
        continue;
      }
      const topY = Math.min(yHigh, yLow);
      const barH = Math.max(1.5, Math.abs(yLow - yHigh) - 1);
      const totalBarW = (bin.totalVolume / vp.maxBinVolume) * stripWidth;
      if (totalBarW <= 0.5) continue;

      const isPoc = Math.abs(bin.midPrice - vp.pocPrice) < 1e-3;
      const upShare = bin.totalVolume > 0 ? bin.upVolume / bin.totalVolume : 0.5;
      const upW = totalBarW * upShare;
      const downW = totalBarW - upW;

      ctx.fillStyle = isPoc ? "rgba(245, 158, 11, 0.52)" : "rgba(45, 212, 191, 0.28)";
      ctx.fillRect(anchorRight - totalBarW, topY, upW, barH);
      ctx.fillStyle = isPoc ? "rgba(245, 158, 11, 0.34)" : "rgba(244, 63, 94, 0.24)";
      ctx.fillRect(anchorRight - downW, topY, downW, barH);
    }

    const vahY = series.priceToCoordinate(vp.vahPrice);
    const valY = series.priceToCoordinate(vp.valPrice);
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    if (vahY !== null && Number.isFinite(vahY)) {
      ctx.beginPath();
      ctx.moveTo(anchorRight - stripWidth, vahY);
      ctx.lineTo(anchorRight, vahY);
      ctx.stroke();
    }
    if (valY !== null && Number.isFinite(valY)) {
      ctx.beginPath();
      ctx.moveTo(anchorRight - stripWidth, valY);
      ctx.lineTo(anchorRight, valY);
      ctx.stroke();
    }
    ctx.restore();

    setVpSummary((prev) =>
      prev &&
      prev.pocPrice === vp.pocPrice &&
      prev.vahPrice === vp.vahPrice &&
      prev.valPrice === vp.valPrice
        ? prev
        : { pocPrice: vp.pocPrice, vahPrice: vp.vahPrice, valPrice: vp.valPrice }
    );
  }, []);

  const scheduleDrawVolumeProfile = useCallback(() => {
    if (vpRafRef.current !== null) {
      cancelAnimationFrame(vpRafRef.current);
    }
    vpRafRef.current = requestAnimationFrame(() => {
      vpRafRef.current = null;
      drawVolumeProfileNow();
    });
  }, [drawVolumeProfileNow]);

  useEffect(() => {
    const teardownChart = () => {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      customPriceLinesRef.current = [];
      referencePriceLinesRef.current = [];
      pocPriceLineRef.current = null;
      overlaySeriesRefs.current = [];
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ma20SeriesRef.current = null;
      ma50SeriesRef.current = null;
      ema20SeriesRef.current = null;
      bbUpperSeriesRef.current = null;
      bbMiddleSeriesRef.current = null;
      bbLowerSeriesRef.current = null;
      rsiSeriesRef.current = null;
      macdLineSeriesRef.current = null;
      macdSignalSeriesRef.current = null;
      macdHistSeriesRef.current = null;
      markersApiRef.current = null;
      activeStructureKeyRef.current = "";
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };

    if (!containerRef.current || sortedPoints.length === 0 || !priceConsistency.isConsistent) {
      teardownChart();
      return;
    }

    const container = containerRef.current;
    const isIntradaySeries =
      timeframe === "15m" || sortedPoints.some((p) => typeof p.time === "number");
    pointByTimeRef.current = new Map(pointByTime);

    const viewKey = `${ticker}::${timeframe}`;
    const isCandleMode = !isComparisonMode && chartType === "candle" && hasValidOHLC;
    const showVolumeSeries = !isComparisonMode && hasValidVolume && showVolume;
    const comparisonKey = isComparisonMode
      ? `cmp:${normalizedOverlaySeries.map((s) => `${s.ticker}:${s.points.length}`).join(",")}`
      : "abs";
    const structureKey = [
      viewKey,
      comparisonKey,
      isCandleMode ? "candle" : "line",
      showVolumeSeries ? "vol1" : "vol0",
      !isComparisonMode && showMa20 ? "ma20" : "no20",
      !isComparisonMode && showMa50 ? "ma50" : "no50",
      !isComparisonMode && showEma20 && ema20Points.length > 0 ? "ema20" : "noema20",
      !isComparisonMode && showBollinger && bbPoints.length > 0 ? "bb1" : "bb0",
      !isComparisonMode && hasRsiPane ? "rsi1" : "rsi0",
      !isComparisonMode && hasMacdPane ? "macd1" : "macd0",
      isIntradaySeries ? "intra" : "daily",
    ].join("|");

    // FAST PATH: Saat background poll (60s/180s) masuk pada ticker & konfigurasi yang sama,
    // update data in-place tanpa membongkar instance chart dan tanpa mereset zoom/pan pengguna!
    if (
      !isComparisonMode &&
      chartRef.current &&
      mainSeriesRef.current &&
      activeStructureKeyRef.current === structureKey
    ) {
      const prevLogical = chartRef.current.timeScale().getVisibleLogicalRange();
      if (isCandleMode) {
        (mainSeriesRef.current as ISeriesApi<"Candlestick">).setData(
          sortedPoints.map((p) => ({
            time: p.time as Time,
            open: p.open ?? p.close,
            high: p.high ?? p.close,
            low: p.low ?? p.close,
            close: p.close,
          }))
        );
      } else {
        (mainSeriesRef.current as ISeriesApi<"Line">).setData(
          sortedPoints.map((p) => ({
            time: p.time as Time,
            value: p.close,
          }))
        );
      }

      if (volumeSeriesRef.current) {
        volumeSeriesRef.current.setData(
          sortedPoints.map((p) => ({
            time: p.time as Time,
            value: p.volume,
            color:
              p.close >= (p.open ?? p.close)
                ? "rgba(46, 184, 134, 0.35)"
                : "rgba(220, 82, 95, 0.35)",
          }))
        );
      }

      if (ma20SeriesRef.current) {
        ma20SeriesRef.current.setData(computeSMA(sortedPoints, 20));
      }
      if (ma50SeriesRef.current) {
        ma50SeriesRef.current.setData(computeSMA(sortedPoints, 50));
      }
      if (ema20SeriesRef.current) {
        ema20SeriesRef.current.setData(
          ema20Points.map((p) => ({ time: p.time as Time, value: p.value }))
        );
      }
      if (bbUpperSeriesRef.current && bbMiddleSeriesRef.current && bbLowerSeriesRef.current) {
        bbUpperSeriesRef.current.setData(
          bbPoints.map((p) => ({ time: p.time as Time, value: p.upper }))
        );
        bbMiddleSeriesRef.current.setData(
          bbPoints.map((p) => ({ time: p.time as Time, value: p.middle }))
        );
        bbLowerSeriesRef.current.setData(
          bbPoints.map((p) => ({ time: p.time as Time, value: p.lower }))
        );
      }
      if (rsiSeriesRef.current) {
        rsiSeriesRef.current.setData(
          rsiPoints.map((p) => ({ time: p.time as Time, value: p.value }))
        );
      }
      if (macdHistSeriesRef.current && macdLineSeriesRef.current && macdSignalSeriesRef.current) {
        macdHistSeriesRef.current.setData(
          macdPoints.map((p) => ({
            time: p.time as Time,
            value: p.histogram,
            color: p.histogram >= 0 ? "rgba(46, 184, 134, 0.55)" : "rgba(220, 82, 95, 0.55)",
          }))
        );
        macdLineSeriesRef.current.setData(
          macdPoints.map((p) => ({ time: p.time as Time, value: p.macd }))
        );
        macdSignalSeriesRef.current.setData(
          macdPoints.map((p) => ({ time: p.time as Time, value: p.signal }))
        );
      }

      if (prevLogical) {
        chartRef.current.timeScale().setVisibleLogicalRange(prevLogical);
      }
      scheduleDrawVolumeProfile();
      return;
    }

    // Simpan visible logical range sebelum rebuild bila masih di ticker & timeframe yang sama
    // (misal saat pengguna mengaktifkan/mematikan MA20, RSI, Volume, atau Candle <-> Line)
    const isSameView = activeViewKeyRef.current === viewKey;
    const preservedRange =
      isSameView && chartRef.current
        ? chartRef.current.timeScale().getVisibleLogicalRange()
        : isSameView && savedLogicalRangeRef.current.viewKey === viewKey
        ? savedLogicalRangeRef.current.range
        : null;

    teardownChart();

    const chart = createChart(container, {
      width: container.clientWidth || 600,
      height: container.clientHeight || 340,
      layout: {
        background: { type: ColorType.Solid, color: "#0B0E15" },
        textColor: "#94A3B8",
        fontFamily: "var(--font-sans), system-ui, -apple-system, sans-serif",
        fontSize: 11,
      },
      localization: {
        priceFormatter: (price: number) =>
          isComparisonMode ? formatPersen(price, 1, true) : formatNumber(price),
        timeFormatter: (time: Time) => {
          if (typeof time === "number") {
            return (
              new Intl.DateTimeFormat("id-ID", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
                timeZone: "Asia/Jakarta",
              }).format(new Date(time * 1000)) + " WIB"
            );
          }
          return String(time);
        },
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.04)", style: 2 },
        horzLines: { color: "rgba(255, 255, 255, 0.04)", style: 2 },
      },
      rightPriceScale: {
        borderColor: "#1B2230",
        scaleMargins: hasValidVolume && showVolume
          ? { top: 0.1, bottom: 0.24 }
          : { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: "#1B2230",
        timeVisible: true,
        secondsVisible: false,
        ...(isIntradaySeries
          ? {
              tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) => {
                if (typeof time !== "number") return String(time);
                const d = new Date(time * 1000);
                if (tickMarkType <= TickMarkType.DayOfMonth) {
                  return new Intl.DateTimeFormat("id-ID", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Jakarta",
                  }).format(d);
                }
                return new Intl.DateTimeFormat("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                  timeZone: "Asia/Jakarta",
                }).format(d);
              },
            }
          : {}),
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "#475569",
          width: 1,
          style: 3,
          labelBackgroundColor: "#1E293B",
        },
        horzLine: {
          color: "#475569",
          width: 1,
          style: 3,
          labelBackgroundColor: "#1E293B",
        },
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: true },
      },
    });

    chartRef.current = chart;

    let series: ISeriesApi<"Line"> | ISeriesApi<"Candlestick">;

    if (isComparisonMode) {
      const baseNormalized = normalizedOverlaySeries[0];
      const baseLineSeries = chart.addSeries(LineSeries, {
        color: "#2DD4BF",
        lineWidth: 2,
        title: baseNormalized.ticker,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
        crosshairMarkerBorderColor: "#2DD4BF",
        crosshairMarkerBackgroundColor: "#FFFFFF",
        priceFormat: {
          type: "custom",
          formatter: (val: number) => formatPersen(val, 1, true),
        },
      });
      baseLineSeries.setData(
        baseNormalized.points.map((pt) => ({
          time: pt.time as Time,
          value: pt.value,
        }))
      );
      baseLineSeries.createPriceLine({
        price: 0,
        color: "rgba(148, 163, 184, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "0%",
      });

      const peerSeriesList: ISeriesApi<"Line">[] = [];
      normalizedOverlaySeries.slice(1).forEach((peerSeries, idx) => {
        const peerColor = OVERLAY_LINE_COLORS[idx % OVERLAY_LINE_COLORS.length];
        const line = chart.addSeries(LineSeries, {
          color: peerColor,
          lineWidth: 2,
          title: peerSeries.ticker,
          crosshairMarkerVisible: true,
          crosshairMarkerRadius: 3,
          priceFormat: {
            type: "custom",
            formatter: (val: number) => formatPersen(val, 1, true),
          },
        });
        line.setData(
          peerSeries.points.map((pt) => ({
            time: pt.time as Time,
            value: pt.value,
          }))
        );
        peerSeriesList.push(line);
      });

      overlaySeriesRefs.current = peerSeriesList;
      series = baseLineSeries;
      mainSeriesRef.current = series;
      mainSeriesModeRef.current = "line";
    } else if (chartType === "candle" && hasValidOHLC) {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#2EB886",
        downColor: "#DC525F",
        borderVisible: false,
        wickUpColor: "#2EB886",
        wickDownColor: "#DC525F",
        priceFormat: {
          type: "custom",
          formatter: (price: number) => formatNumber(price),
        },
      });

      const candleData = sortedPoints.map((p) => ({
        time: p.time as Time,
        open: p.open ?? p.close,
        high: p.high ?? p.close,
        low: p.low ?? p.close,
        close: p.close,
      }));
      candleSeries.setData(candleData);
      series = candleSeries;
    } else {
      const lineSeries = chart.addSeries(LineSeries, {
        color: "#1E7B85",
        lineWidth: 2,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
        crosshairMarkerBorderColor: "#1E7B85",
        crosshairMarkerBackgroundColor: "#FFFFFF",
        priceFormat: {
          type: "custom",
          formatter: (price: number) => formatNumber(price),
        },
      });

      const lineData = sortedPoints.map((p) => ({
        time: p.time as Time,
        value: p.close,
      }));
      lineSeries.setData(lineData);
      series = lineSeries;
    }

    if (!isComparisonMode) {
      mainSeriesRef.current = series;
      mainSeriesModeRef.current = chartType === "candle" && hasValidOHLC ? "candle" : "line";
    }

    // Pasang Histogram Volume di bawah grafik harga bila tersedia volume nyata
    if (!isComparisonMode && showVolumeSeries) {
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
      });
      chart.priceScale("volume").applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });
      volumeSeries.setData(
        sortedPoints.map((p) => ({
          time: p.time as Time,
          value: p.volume,
          color:
            p.close >= (p.open ?? p.close)
              ? "rgba(46, 184, 134, 0.35)"
              : "rgba(220, 82, 95, 0.35)",
        }))
      );
      volumeSeriesRef.current = volumeSeries;
    }

    // Overlay Moving Average (MA20 / MA50)
    if (!isComparisonMode && showMa20) {
      const ma20Data = computeSMA(sortedPoints, 20);
      if (ma20Data.length > 0) {
        const ma20Series = chart.addSeries(LineSeries, {
          color: "#F59E0B",
          lineWidth: 1,
          crosshairMarkerVisible: false,
          lastValueVisible: false,
          priceLineVisible: false,
        });
        ma20Series.setData(ma20Data);
        ma20SeriesRef.current = ma20Series;
      }
    }
    if (!isComparisonMode && showMa50) {
      const ma50Data = computeSMA(sortedPoints, 50);
      if (ma50Data.length > 0) {
        const ma50Series = chart.addSeries(LineSeries, {
          color: "#A855F7",
          lineWidth: 1,
          crosshairMarkerVisible: false,
          lastValueVisible: false,
          priceLineVisible: false,
        });
        ma50Series.setData(ma50Data);
        ma50SeriesRef.current = ma50Series;
      }
    }
    if (!isComparisonMode && showEma20 && ema20Points.length > 0) {
      const ema20Series = chart.addSeries(LineSeries, {
        color: "#2DD4BF",
        lineWidth: 1,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      ema20Series.setData(ema20Points.map((p) => ({ time: p.time as Time, value: p.value })));
      ema20SeriesRef.current = ema20Series;
    }
    if (!isComparisonMode && showBollinger && bbPoints.length > 0) {
      const bbUpper = chart.addSeries(LineSeries, {
        color: "rgba(148, 163, 184, 0.72)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      const bbMiddle = chart.addSeries(LineSeries, {
        color: "rgba(148, 163, 184, 0.38)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      const bbLower = chart.addSeries(LineSeries, {
        color: "rgba(148, 163, 184, 0.72)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      bbUpper.setData(bbPoints.map((p) => ({ time: p.time as Time, value: p.upper })));
      bbMiddle.setData(bbPoints.map((p) => ({ time: p.time as Time, value: p.middle })));
      bbLower.setData(bbPoints.map((p) => ({ time: p.time as Time, value: p.lower })));
      bbUpperSeriesRef.current = bbUpper;
      bbMiddleSeriesRef.current = bbMiddle;
      bbLowerSeriesRef.current = bbLower;
    }

    // Pasang penanda event (Dividen/Katalis/Berita) & garis Wajar Mean / Target Beli secara imperatif
    if (!isComparisonMode) {
      markersApiRef.current = createSeriesMarkers(series, []);
    }

    // Sub-pane indikator RSI (14) & MACD (12, 26, 9) pada pane bawaan lightweight-charts v5
    let nextPaneIndex = 1;
    if (!isComparisonMode && hasRsiPane) {
      const rsiPaneIdx = nextPaneIndex;
      nextPaneIndex += 1;
      const rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: "#38BDF8",
          lineWidth: 2,
          crosshairMarkerVisible: true,
          crosshairMarkerRadius: 3,
          lastValueVisible: true,
          priceLineVisible: false,
          priceFormat: {
            type: "custom",
            formatter: (val: number) => formatDesimal(val, 1),
          },
          autoscaleInfoProvider: () => ({
            priceRange: { minValue: 0, maxValue: 100 },
          }),
        },
        rsiPaneIdx
      );
      rsiSeries.setData(rsiPoints.map((p) => ({ time: p.time as Time, value: p.value })));
      rsiSeriesRef.current = rsiSeries;
      rsiSeries.createPriceLine({
        price: 70,
        color: "rgba(220, 82, 95, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "OB 70",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "rgba(46, 184, 134, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "OS 30",
      });
      chart.priceScale("right", rsiPaneIdx).applyOptions({
        borderColor: "#1E2736",
        scaleMargins: { top: 0.12, bottom: 0.12 },
      });
    }

    if (!isComparisonMode && hasMacdPane) {
      const macdPaneIdx = nextPaneIndex;
      nextPaneIndex += 1;
      const macdHistSeries = chart.addSeries(
        HistogramSeries,
        {
          priceLineVisible: false,
          lastValueVisible: false,
          priceFormat: {
            type: "custom",
            formatter: (val: number) => formatDesimal(val, 1),
          },
        },
        macdPaneIdx
      );
      const macdLineSeries = chart.addSeries(
        LineSeries,
        {
          color: "#38BDF8",
          lineWidth: 2,
          crosshairMarkerVisible: true,
          crosshairMarkerRadius: 3,
          lastValueVisible: true,
          priceLineVisible: false,
          priceFormat: {
            type: "custom",
            formatter: (val: number) => formatDesimal(val, 1),
          },
        },
        macdPaneIdx
      );
      const macdSignalSeries = chart.addSeries(
        LineSeries,
        {
          color: "#F59E0B",
          lineWidth: 1,
          crosshairMarkerVisible: false,
          lastValueVisible: false,
          priceLineVisible: false,
          priceFormat: {
            type: "custom",
            formatter: (val: number) => formatDesimal(val, 1),
          },
        },
        macdPaneIdx
      );

      macdHistSeries.setData(
        macdPoints.map((p) => ({
          time: p.time as Time,
          value: p.histogram,
          color: p.histogram >= 0 ? "rgba(46, 184, 134, 0.55)" : "rgba(220, 82, 95, 0.55)",
        }))
      );
      macdLineSeries.setData(macdPoints.map((p) => ({ time: p.time as Time, value: p.macd })));
      macdSignalSeries.setData(macdPoints.map((p) => ({ time: p.time as Time, value: p.signal })));
      macdLineSeries.createPriceLine({
        price: 0,
        color: "rgba(148, 163, 184, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "",
      });

      macdHistSeriesRef.current = macdHistSeries;
      macdLineSeriesRef.current = macdLineSeries;
      macdSignalSeriesRef.current = macdSignalSeries;

      chart.priceScale("right", macdPaneIdx).applyOptions({
        borderColor: "#1E2736",
        scaleMargins: { top: 0.14, bottom: 0.14 },
      });
    }

    if (!isComparisonMode && oscillatorCount > 0) {
      const panes = chart.panes();
      if (oscillatorCount === 1) {
        panes[0]?.setStretchFactor(0.73);
        panes[1]?.setStretchFactor(0.27);
      } else {
        panes[0]?.setStretchFactor(0.56);
        panes[1]?.setStretchFactor(0.22);
        panes[2]?.setStretchFactor(0.22);
      }
    }

    activeViewKeyRef.current = viewKey;
    activeStructureKeyRef.current = structureKey;

    if (preservedRange) {
      chart.timeScale().setVisibleLogicalRange(preservedRange);
    } else {
      chart.timeScale().fitContent();
    }

    chart.timeScale().subscribeVisibleLogicalRangeChange((nextRange) => {
      savedLogicalRangeRef.current = {
        viewKey,
        range: nextRange ? { from: nextRange.from, to: nextRange.to } : null,
      };
      scheduleDrawVolumeProfile();
    });

    // Subscribe ke perpindahan crosshair untuk tooltip interaktif (O(1) lookup via Map)
    chart.subscribeCrosshairMove((param) => {
      if (
        param.point === undefined ||
        !param.time ||
        param.point.x < 0 ||
        param.point.x > container.clientWidth ||
        param.point.y < 0 ||
        param.point.y > container.clientHeight
      ) {
        setHoverData(null);
      } else {
        const timeKey =
          typeof param.time === "string" || typeof param.time === "number"
            ? String(param.time)
            : "";
        const matched = pointByTimeRef.current.get(timeKey);
        if (matched) {
          setHoverData({
            time: matched.time,
            close: matched.close,
            open: matched.open,
            high: matched.high,
            low: matched.low,
            volume: matched.volume,
            dividend: matched.dividend,
          });
        }
      }
    });

    // Subscribe ke klik pada kanvas grafik untuk menggambar garis S/R atau klik Setup Entry/SL/TP
    chart.subscribeClick((param) => {
      const mode = drawModeRef.current;
      if (mode === "none" || !param.point || !mainSeriesRef.current) return;
      const rawPrice = mainSeriesRef.current.coordinateToPrice(param.point.y);
      if (rawPrice === null || !Number.isFinite(rawPrice) || rawPrice < IDX_REGULAR_MIN_PRICE) return;

      const snapped = snapToIdxTick(rawPrice, "nearest");
      const activeTkr = tickerRef.current.trim().toUpperCase();
      if (!activeTkr) return;

      if (mode === "sr") {
        addChartDrawingRef.current(activeTkr, {
          price: snapped,
          currentPrice: currentPriceRef.current,
        });
      } else if (mode === "setup") {
        const cur = draftSetupRef.current;
        if (!cur.entry) {
          setDraftSetupState({ ticker: activeTkr, entry: snapped, sl: undefined, tp: undefined });
        } else if (!cur.sl) {
          setDraftSetupState({ ticker: activeTkr, entry: cur.entry, sl: snapped, tp: undefined });
        } else if (!cur.tp) {
          setDraftSetupState({ ticker: activeTkr, entry: cur.entry, sl: cur.sl, tp: snapped });
        } else {
          setDraftSetupState({ ticker: activeTkr, entry: snapped, sl: undefined, tp: undefined });
        }
      }
    });

    // ResizeObserver responsif untuk menyesuaikan lebar dan tinggi grafik secara otomatis
    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0 || !entries[0].contentRect) return;
      const newWidth = Math.round(entries[0].contentRect.width);
      const newHeight = Math.round(entries[0].contentRect.height);
      if (newWidth > 0 && newHeight > 0 && chartRef.current) {
        chartRef.current.applyOptions({ width: newWidth, height: newHeight });
        scheduleDrawVolumeProfile();
      }
    });

    resizeObserver.observe(container);
    resizeObserverRef.current = resizeObserver;
    scheduleDrawVolumeProfile();
  }, [
    ticker,
    sortedPoints,
    pointByTime,
    timeframe,
    chartType,
    hasValidOHLC,
    hasValidVolume,
    showVolume,
    showMa20,
    showMa50,
    showEma20,
    showBollinger,
    ema20Points,
    bbPoints,
    hasRsiPane,
    hasMacdPane,
    oscillatorCount,
    rsiPoints,
    macdPoints,
    showFairValue,
    showTargetBuy,
    fairValuePrice,
    targetBuyPrice,
    priceConsistency.isConsistent,
    isComparisonMode,
    normalizedOverlaySeries,
    scheduleDrawVolumeProfile,
  ]);

  // Sinkronkan marker Dividen, Katalis & Berita secara imperatif tanpa membongkar chart
  useEffect(() => {
    if (isComparisonMode || !mainSeriesRef.current) return;
    const mapped: SeriesMarker<Time>[] = chartEventMarkers.map((m) => ({
      time: m.time as Time,
      position: m.position,
      color: m.color,
      shape: m.shape,
      size: m.text ? 1.15 : 1,
      ...(m.text ? { text: m.text } : {}),
    }));
    if (markersApiRef.current) {
      markersApiRef.current.setMarkers(mapped);
    } else {
      markersApiRef.current = createSeriesMarkers(mainSeriesRef.current, mapped);
    }
  }, [
    chartEventMarkers,
    isComparisonMode,
    ticker,
    timeframe,
    chartType,
    points.length,
    showVolume,
    showMa20,
    showMa50,
    showEma20,
    showBollinger,
    showRsi,
    showMacd,
    showFairValue,
    showTargetBuy,
  ]);

  // Sinkronkan gambar Volume Profile (Canvas 2D) secara imperatif saat toggle berubah
  useEffect(() => {
    scheduleDrawVolumeProfile();
  }, [
    showVolumeProfile,
    isComparisonMode,
    sortedPoints,
    scheduleDrawVolumeProfile,
  ]);

  // Sinkronkan tick harga quote terbaru ke candle/line berjalan tanpa membuat ulang instance chart
  useEffect(() => {
    if (isComparisonMode || !liveBarUpdate || !mainSeriesRef.current || !chartRef.current) return;
    const bar = liveBarUpdate.point;
    pointByTimeRef.current.set(String(bar.time), bar);
    if (mainSeriesModeRef.current === "candle") {
      (mainSeriesRef.current as ISeriesApi<"Candlestick">).update({
        time: bar.time as Time,
        open: bar.open ?? bar.close,
        high: bar.high ?? bar.close,
        low: bar.low ?? bar.close,
        close: bar.close,
      });
    } else {
      (mainSeriesRef.current as ISeriesApi<"Line">).update({
        time: bar.time as Time,
        value: bar.close,
      });
    }
  }, [liveBarUpdate, isComparisonMode]);

  // Terapkan garis Support/Resistance & draf Setup Entry/SL/TP secara imperatif tanpa recreate chart
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;

    for (const prevLine of customPriceLinesRef.current) {
      try {
        series.removePriceLine(prevLine);
      } catch {
        // Abaikan jika series baru dibangun ulang
      }
    }
    if (isComparisonMode) {
      customPriceLinesRef.current = [];
      return;
    }
    const nextHandles: IPriceLine[] = [];

    for (const drawing of tickerDrawings) {
      const color =
        drawing.kind === "support"
          ? "#22C55E"
          : drawing.kind === "resistance"
          ? "#EF4444"
          : "#F59E0B";
      nextHandles.push(
        series.createPriceLine({
          price: drawing.price,
          color,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: drawing.label,
        })
      );
    }

    if (activeDraftSetup.entry && activeDraftSetup.entry > 0) {
      nextHandles.push(
        series.createPriceLine({
          price: activeDraftSetup.entry,
          color: "#2DD4BF",
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: "Entry",
        })
      );
    }
    if (activeDraftSetup.sl && activeDraftSetup.sl > 0) {
      nextHandles.push(
        series.createPriceLine({
          price: activeDraftSetup.sl,
          color: "#EF4444",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "SL",
        })
      );
    }
    if (activeDraftSetup.tp && activeDraftSetup.tp > 0) {
      nextHandles.push(
        series.createPriceLine({
          price: activeDraftSetup.tp,
          color: "#22C55E",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "TP",
        })
      );
    }

    customPriceLinesRef.current = nextHandles;
  }, [
    tickerDrawings,
    activeDraftSetup,
    ticker,
    timeframe,
    chartType,
    points.length,
    showVolume,
    showMa20,
    showMa50,
    showEma20,
    showBollinger,
    showRsi,
    showMacd,
    showFairValue,
    showTargetBuy,
    isComparisonMode,
  ]);

  // Terapkan garis Wajar Mean & Target Beli secara imperatif tanpa recreate instance chart (reset zoom/pan)
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;

    for (const prevLine of referencePriceLinesRef.current) {
      try {
        series.removePriceLine(prevLine);
      } catch {
        // Abaikan jika series baru dibangun ulang
      }
    }
    if (isComparisonMode) {
      referencePriceLinesRef.current = [];
      return;
    }

    const nextHandles: IPriceLine[] = [];
    if (showFairValue && fairValuePrice && fairValuePrice > 0) {
      nextHandles.push(
        series.createPriceLine({
          price: fairValuePrice,
          color: "#2DD4BF",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "Wajar Mean",
        })
      );
    }
    if (showTargetBuy && targetBuyPrice && targetBuyPrice > 0) {
      nextHandles.push(
        series.createPriceLine({
          price: targetBuyPrice,
          color: "#22C55E",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "Target Beli",
        })
      );
    }
    referencePriceLinesRef.current = nextHandles;
  }, [
    fairValuePrice,
    targetBuyPrice,
    showFairValue,
    showTargetBuy,
    isComparisonMode,
    ticker,
    timeframe,
    chartType,
    points.length,
    showVolume,
    showMa20,
    showMa50,
    showEma20,
    showBollinger,
    showRsi,
    showMacd,
  ]);

  // Format tanggal Indonesia untuk tooltip
  const formatTooltipDate = (rawTime: string | number) => {
    try {
      const d = typeof rawTime === "number" ? new Date(rawTime * 1000) : new Date(rawTime);
      if (isNaN(d.getTime())) return String(rawTime);
      if (typeof rawTime === "number") {
        return (
          new Intl.DateTimeFormat("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Asia/Jakarta",
          }).format(d) + " WIB"
        );
      }
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(d);
    } catch {
      return String(rawTime);
    }
  };

  const latestPoint = liveBarUpdate?.point ?? (sortedPoints.length > 0 ? sortedPoints[sortedPoints.length - 1] : null);
  const activeBar = hoverData ?? (latestPoint
    ? {
        time: latestPoint.time,
        close: latestPoint.close,
        open: latestPoint.open,
        high: latestPoint.high,
        low: latestPoint.low,
        volume: latestPoint.volume,
        dividend: latestPoint.dividend,
      }
    : null);
  const isUpBar = activeBar && activeBar.open !== undefined ? activeBar.close > activeBar.open : false;
  const isDownBar = activeBar && activeBar.open !== undefined ? activeBar.close < activeBar.open : false;

  return (
    <div className="flex flex-col bg-[#0B0E15] overflow-hidden font-sans">
      {/* Sub-Header: Kontrol Tampilan, Indikator & Timeframe */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#0F131C] border-b border-white/[0.07] text-xs">
        {/* Kiri: Tipe Grafik, Toggle Indikator & Penanda Dividen Info */}
        <div className="flex flex-wrap items-center gap-2">
          {hasValidOHLC && (
            <div className="flex items-center bg-[#080A0F] p-0.5 rounded-[3px] border border-[#1B2230]">
              {[
                { id: "line" as const, label: "Garis", icon: <TrendingUp className="w-3 h-3" /> },
                { id: "candle" as const, label: "Lilin", icon: <BarChart2 className="w-3 h-3" /> },
              ].map((opt) => {
                const isActive = chartType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateChartPreferencesStorage({ chartType: opt.id })}
                    className={`relative z-10 flex items-center space-x-1 px-2 py-0.5 rounded-[2px] text-[11px] transition-colors ${
                      isActive ? "text-slate-100 font-semibold" : "text-slate-400 hover:text-slate-200"
                    }`}
                    title={opt.id === "line" ? "Grafik Garis" : "Grafik Lilin (Candlestick OHLC)"}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="chart-type-pill"
                        transition={SPRING_SNAP}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[2px] bg-[#1B2230] border border-[#2A3446] -z-10"
                      />
                    )}
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Toggle Indikator Teknikal & Garis Wajar */}
          <div className="flex items-center flex-wrap gap-1">
            {hasValidVolume && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showVolume: !showVolume })}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition ${
                  showVolume
                    ? "bg-[#1E7B85]/20 border-[#1E7B85] text-slate-100"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title="Tampilkan / sembunyikan histogram volume"
              >
                Vol
              </button>
            )}
            <button
              type="button"
              onClick={() => updateChartPreferencesStorage({ showMa20: !showMa20 })}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition flex items-center space-x-1 ${
                showMa20
                  ? "bg-[#F59E0B]/15 border-[#F59E0B]/60 text-[#FCD34D]"
                  : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
              }`}
              title={`Moving Average 20 bar (${isWeeklyTimeframe ? "20 minggu" : "20 hari"})`}
            >
              <span>MA20</span>
            </button>
            <button
              type="button"
              onClick={() => updateChartPreferencesStorage({ showMa50: !showMa50 })}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition flex items-center space-x-1 ${
                showMa50
                  ? "bg-[#A855F7]/15 border-[#A855F7]/60 text-[#D8B4FE]"
                  : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
              }`}
              title={`Moving Average 50 bar (${isWeeklyTimeframe ? "50 minggu" : "50 hari"})`}
            >
              <span>MA50</span>
            </button>
            {ema20Points.length > 0 && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showEma20: !showEma20 })}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition flex items-center space-x-1 ${
                  showEma20
                    ? "bg-[#2DD4BF]/15 border-[#2DD4BF]/60 text-[#5EEAD4]"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title="Exponential Moving Average 20 bar (lebih responsif terhadap momentum)"
              >
                <span>EMA20</span>
              </button>
            )}
            {bbPoints.length > 0 && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showBollinger: !showBollinger })}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition flex items-center space-x-1 ${
                  showBollinger
                    ? "bg-slate-400/15 border-slate-400/60 text-slate-100"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title="Bollinger Bands (20, 2σ) — mengukur volatilitas & rentang deviasi harga"
              >
                <span>BB</span>
              </button>
            )}
            {rsiPoints.length > 0 && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showRsi: !showRsi })}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition flex items-center space-x-1 ${
                  showRsi
                    ? "bg-[#38BDF8]/15 border-[#38BDF8]/60 text-[#7DD3FC]"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title="Relative Strength Index (14 bar) di sub-panel bawah grafik"
              >
                <span>RSI</span>
              </button>
            )}
            {macdPoints.length > 0 && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showMacd: !showMacd })}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition flex items-center space-x-1 ${
                  showMacd
                    ? "bg-[#38BDF8]/15 border-[#F59E0B]/60 text-[#FCD34D]"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title="MACD (12, 26, 9) — momentum tren & histogram di sub-panel bawah grafik"
              >
                <span>MACD</span>
              </button>
            )}
            {fairValuePrice && fairValuePrice > 0 && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showFairValue: !showFairValue })}
                className={`px-2 py-1 rounded text-[11px] font-sans border transition ${
                  showFairValue
                    ? "bg-[#2DD4BF]/15 border-[#2DD4BF]/60 text-[#2DD4BF]"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title={`Garis target harga wajar P/E Mean (${formatRupiah(fairValuePrice)})`}
              >
                Wajar
              </button>
            )}
            {targetBuyPrice && targetBuyPrice > 0 && (
              <button
                type="button"
                onClick={() => updateChartPreferencesStorage({ showTargetBuy: !showTargetBuy })}
                className={`px-2 py-1 rounded text-[11px] font-sans border transition ${
                  showTargetBuy
                    ? "bg-[#2EB886]/15 border-[#2EB886]/60 text-[#2EB886]"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title={`Garis Target Harga Beli pribadi (${formatRupiah(targetBuyPrice)})`}
              >
                Target
              </button>
            )}

            {/* Alat Gambar S/R & Setup Risk/Reward di Grafik */}
            <button
              type="button"
              onClick={() => setDrawMode((prev) => (prev === "sr" ? "none" : "sr"))}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition inline-flex items-center gap-1 ${
                drawMode === "sr"
                  ? "bg-[#1E7B85] border-[#2DD4BF] text-white font-semibold"
                  : tickerDrawings.length > 0
                  ? "bg-[#161E2B] border-[#2DD4BF]/40 text-[#2DD4BF]"
                  : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
              }`}
              title="Tambah garis Horizontal Support / Resistance dengan klik langsung di grafik"
            >
              <Minus className="w-3 h-3" aria-hidden="true" />
              <span>+ S/R</span>
              {tickerDrawings.length > 0 && (
                <span className="px-1 rounded-full bg-black/30 text-[9.5px] tnum">
                  {tickerDrawings.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawMode((prev) => (prev === "setup" ? "none" : "setup"))}
              className={`px-2 py-1 rounded text-[11px] font-sans border transition inline-flex items-center gap-1 ${
                drawMode === "setup"
                  ? "bg-[#1E7B85] border-[#2DD4BF] text-white font-semibold"
                  : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
              }`}
              title="Klik Entry, Stop Loss, dan Take Profit langsung di grafik lalu kirim ke Kalkulator Lot"
            >
              <Crosshair className="w-3 h-3" aria-hidden="true" />
              <span>Setup R/R</span>
            </button>

            <button
              type="button"
              disabled={isComparisonMode}
              onClick={() => updateChartPreferencesStorage({ showCatalystMarkers: !showCatalystMarkers })}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition ${
                isComparisonMode
                  ? "bg-[#080B10] border-[#1B2230] text-slate-600 cursor-not-allowed"
                  : showCatalystMarkers
                  ? "bg-[#F59E0B]/15 border-[#F59E0B]/55 text-[#FCD34D]"
                  : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
              }`}
              title="Tampilkan pin Dividen (D), Laba (E), RUPS (R), dan Berita (N) pada grafik"
            >
              Event (D/E/N)
            </button>

            {hasValidVolume && (
              <button
                type="button"
                disabled={isComparisonMode}
                onClick={() => updateChartPreferencesStorage({ showVolumeProfile: !showVolumeProfile })}
                className={`px-2 py-1 rounded text-[11px] font-mono border transition ${
                  isComparisonMode
                    ? "bg-[#080B10] border-[#1B2230] text-slate-600 cursor-not-allowed"
                    : showVolumeProfile
                    ? "bg-[#1E7B85]/25 border-[#2DD4BF]/55 text-[#2DD4BF]"
                    : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
                }`}
                title="Overlay Volume Profile horizontal (POC & Value Area 70%) pada rentang candle terlihat"
              >
                Vol Profile
              </button>
            )}

            <button
              type="button"
              disabled={!canCompareOverlay}
              onClick={() => setIsOverlayStripOpen((prev) => !prev)}
              className={`px-2 py-1 rounded text-[11px] font-sans border transition inline-flex items-center gap-1 ${
                !canCompareOverlay
                  ? "bg-[#080B10] border-[#1B2230] text-slate-600 cursor-not-allowed"
                  : isComparisonMode || isOverlayStripOpen
                  ? "bg-[#1E7B85]/25 border-[#2DD4BF]/60 text-[#2DD4BF] font-semibold"
                  : "bg-[#080B10] border-[#1E2736] text-slate-400 hover:text-slate-200"
              }`}
              title={
                canCompareOverlay
                  ? "Tumpuk perbandingan kinerja relatif (%) terhadap IHSG atau saham pembanding"
                  : "Overlay perbandingan relatif (%) tersedia pada timeframe 1Bl ke atas"
              }
            >
              <GitCompareArrows className="w-3 h-3" aria-hidden="true" />
              <span>Bandingkan (%)</span>
              {activeOverlayTickers.length > 0 && (
                <span className="px-1 rounded-full bg-black/30 text-[9.5px] font-mono tnum">
                  +{activeOverlayTickers.length}
                </span>
              )}
            </button>
          </div>

          <div className="hidden md:flex items-center space-x-1.5 text-[11px] text-slate-400">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]"></span>
            <span>Dividen</span>
          </div>
        </div>

        {/* Kanan: Timeframe selector & Tombol Perbesar Kanvas */}
        <div className="flex items-center gap-1.5">
          <div className="flex flex-wrap items-center gap-0.5 bg-[#080A0F] p-0.5 rounded-[3px] border border-[#1B2230]">
            {HISTORY_RANGES.map((tf) => {
              const isActive = timeframe === tf;
              const isDisabledIntraday = tf === "15m" && provider !== "yahoo";
              return (
                <button
                  key={tf}
                  type="button"
                  disabled={isDisabledIntraday}
                  onClick={() => onTimeframeChange(tf)}
                  title={
                    isDisabledIntraday
                      ? "Intraday 15m hanya tersedia pada mode data live Yahoo Finance"
                      : tf === "15m"
                      ? "Grafik intraday 15 menit (~5 sesi bursa terakhir)"
                      : undefined
                  }
                  className={`relative z-10 px-2 py-0.5 rounded-[2px] text-[11px] font-mono transition-colors ${
                    isDisabledIntraday
                      ? "text-slate-600 cursor-not-allowed"
                      : isActive
                      ? "text-[#2DD4BF] font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="chart-timeframe-pill"
                      transition={SPRING_SNAP}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[2px] bg-[#1B2230] border border-[#2A3446] -z-10"
                    />
                  )}
                  <span>{tf}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className={`p-1.5 rounded-[3px] border transition hidden sm:inline-flex items-center justify-center ${
              isExpanded
                ? "bg-[#1B2230] border-[#2A3446] text-[#2DD4BF]"
                : "bg-[#080A0F] border-[#1B2230] text-slate-400 hover:text-slate-200 hover:border-[#2A3446]"
            }`}
            title={isExpanded ? "Kembalikan ukuran grafik" : "Perbesar tinggi grafik"}
            aria-label={isExpanded ? "Kembalikan ukuran grafik" : "Perbesar tinggi grafik"}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Tooltip Bar di atas kanvas: Nilai saat crosshair aktif atau bar terakhir */}
      <div className="px-3.5 py-1.5 bg-[var(--term-surface)] border-b border-[var(--term-border)] min-h-[32px] flex items-center justify-between gap-2 text-xs text-slate-300 font-mono tnum">
        {isComparisonMode && activeBar ? (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="text-[var(--term-ink-2)] font-sans text-[11px]">
              {hoverData ? formatTooltipDate(activeBar.time) : `Akhir · ${formatTooltipDate(activeBar.time)}`}
            </span>
            {normalizedOverlaySeries.map((seriesItem, idx) => {
              const hoveredVal = overlayReturnByTickerAndTime
                .get(seriesItem.ticker)
                ?.get(String(activeBar.time));
              const val = hoveredVal !== undefined ? hoveredVal : seriesItem.totalReturnPct;
              const dotColor =
                idx === 0 ? "#2DD4BF" : OVERLAY_LINE_COLORS[(idx - 1) % OVERLAY_LINE_COLORS.length];
              return (
                <span key={seriesItem.ticker} className="inline-flex items-center gap-1.5 text-[11px]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-[var(--term-ink)]">{seriesItem.ticker}:</span>
                  <span className={val >= 0 ? "text-[var(--term-bull)] font-semibold" : "text-[var(--term-bear)] font-semibold"}>
                    {formatPersen(val, 1, true)}
                  </span>
                </span>
              );
            })}
          </div>
        ) : activeBar ? (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="text-[var(--term-ink-2)] font-sans text-[11px]">
              {hoverData ? formatTooltipDate(activeBar.time) : `Bar terakhir · ${formatTooltipDate(activeBar.time)}`}
            </span>
            <div className="flex items-center space-x-1.5">
              <span className="text-[var(--term-ink-2)] font-sans text-[11px]">Tutup:</span>
              <span
                className={`font-semibold ${
                  isUpBar ? "text-[var(--term-bull)]" : isDownBar ? "text-[var(--term-bear)]" : "text-[var(--term-ink)]"
                }`}
              >
                {formatRupiah(activeBar.close)}
              </span>
            </div>
            {hasValidOHLC && activeBar.open !== undefined && (
              <>
                <span className="text-[11px] text-slate-300">
                  <span className="text-slate-500">B:</span> {formatNumber(activeBar.open)}
                </span>
                <span className="text-[11px] text-slate-300">
                  <span className="text-[var(--term-bull)]/80">T:</span> {formatNumber(activeBar.high || activeBar.close)}
                </span>
                <span className="text-[11px] text-slate-300">
                  <span className="text-[var(--term-bear)]/80">R:</span> {formatNumber(activeBar.low || activeBar.close)}
                </span>
              </>
            )}
            {hasValidVolume && activeBar.volume !== undefined && activeBar.volume > 0 && (
              <span className="text-[11px] text-slate-400">
                Vol: <span className="text-slate-200">{formatCompactVolume(activeBar.volume)}</span>
              </span>
            )}
            {hasRsiPane && rsiByTime.has(String(activeBar.time)) && (
              <span className="text-[11px] text-slate-400">
                RSI(14):{" "}
                <span
                  className={`font-semibold ${
                    (rsiByTime.get(String(activeBar.time)) ?? 50) >= 70
                      ? "text-[#DC525F]"
                      : (rsiByTime.get(String(activeBar.time)) ?? 50) <= 30
                      ? "text-[#2EB886]"
                      : "text-[#7DD3FC]"
                  }`}
                >
                  {formatDesimal(rsiByTime.get(String(activeBar.time)) ?? 50, 1)}
                </span>
              </span>
            )}
            {hasMacdPane && macdByTime.has(String(activeBar.time)) && (() => {
              const m = macdByTime.get(String(activeBar.time))!;
              return (
                <span className="text-[11px] text-slate-400">
                  MACD:{" "}
                  <span className="text-[#7DD3FC] font-semibold">{formatDesimal(m.macd, 1)}</span>
                  <span className="text-slate-500"> / </span>
                  <span className="text-[#FCD34D]">{formatDesimal(m.signal, 1)}</span>
                  <span className="text-slate-500"> (</span>
                  <span className={m.histogram >= 0 ? "text-[#2EB886]" : "text-[#DC525F]"}>
                    {m.histogram >= 0 ? "+" : ""}
                    {formatDesimal(m.histogram, 1)}
                  </span>
                  <span className="text-slate-500">)</span>
                </span>
              );
            })()}
            {activeBar.dividend !== undefined && activeBar.dividend > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/20 text-[#F59E0B] font-semibold text-[11px]">
                Dividen: {formatRupiah(activeBar.dividend)} per lembar
              </span>
            )}
            {showCatalystMarkers &&
              markerMapByTime.get(String(activeBar.time))?.events
                .filter((ev) => !(ev.kind === "DIVIDEND" && activeBar.dividend))
                .slice(0, 2)
                .map((ev, idx) => (
                  <span
                    key={`${ev.kind}-${idx}`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#161E2B] border border-[#2DD4BF]/35 text-[10.5px] font-sans text-slate-200 max-w-[260px] truncate"
                    title={ev.title}
                  >
                    <span className="font-mono font-bold text-[#2DD4BF]">{ev.shortCode}</span>
                    <span className="truncate">{ev.title}</span>
                  </span>
                ))}
          </div>
        ) : (
          <div className="flex items-center space-x-2 text-slate-400 text-[11px] font-sans">
            <span>Arahkan kursor atau sentuh grafik untuk rincian tanggal dan harga</span>
          </div>
        )}

        {(isLoading || isOverlayLoading) && (
          <span className="text-[11px] text-[#2DD4BF] animate-pulse font-sans shrink-0">
            Memperbarui...
          </span>
        )}
      </div>

      {/* Strip Overlay Perbandingan Kinerja Relatif (%) */}
      {canCompareOverlay && (isOverlayStripOpen || activeOverlayTickers.length > 0) && (
        <div className="px-3.5 py-2 bg-[#0D131D] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-[#1E7B85]/20 border border-[#2DD4BF]/35 text-[#2DD4BF] font-mono text-[10px] font-semibold">
              Overlay %
            </span>
            {quickOverlayCandidates.map((sym) => {
              const isSelected = activeOverlayTickers.includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => toggleOverlayTicker(sym)}
                  className={`px-2 py-0.5 rounded border font-mono text-[10.5px] transition ${
                    isSelected
                      ? "bg-[#1E7B85] border-[#2DD4BF] text-white font-semibold"
                      : "bg-[#080B10] border-[#1E2736] text-slate-300 hover:border-slate-500 hover:text-white"
                  }`}
                >
                  {isSelected ? `✓ ${sym}` : `+ ${sym}`}
                </button>
              );
            })}

            <form onSubmit={handleAddCustomOverlay} className="inline-flex items-center gap-1">
              <input
                id="chart-overlay-ticker-input"
                name="chartOverlayTicker"
                type="text"
                value={customOverlayInput}
                onChange={(e) => setCustomOverlayInput(e.target.value.toUpperCase())}
                placeholder="Kode (mis. BBRI)"
                maxLength={5}
                aria-label="Tambah kode saham pembanding"
                className="w-24 px-2 py-0.5 rounded bg-[#080B10] border border-[#1E2736] text-[10.5px] font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#2DD4BF]"
              />
              <button
                type="submit"
                aria-label="Tambahkan ticker pembanding"
                className="p-1 rounded bg-[#161E2B] hover:bg-[#1E7B85] border border-[#25354A] text-slate-200 transition"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
              </button>
            </form>
          </div>

          {activeOverlayTickers.length > 0 && (
            <button
              type="button"
              onClick={() => setOverlayTickers([])}
              className="px-2 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[10.5px] text-slate-300 hover:text-white transition"
            >
              Kembali ke Harga (Rp)
            </button>
          )}
        </div>
      )}

      {/* Strip Interaktif Alat Gambar S/R & Setup Entry/SL/TP */}
      {(drawMode !== "none" || tickerDrawings.length > 0) && (
        <div className="px-3.5 py-1.5 bg-[#0D131D] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans">
          {drawMode === "sr" ? (
            <div className="flex flex-wrap items-center gap-2 text-slate-200">
              <span className="px-1.5 py-0.5 rounded bg-[#1E7B85]/25 border border-[#2DD4BF]/40 text-[#2DD4BF] font-mono text-[10px] font-semibold">
                Mode Garis S/R
              </span>
              <span className="text-slate-400">
                Klik di bawah harga untuk <strong className="text-[#22C55E]">Support</strong> atau di atas harga untuk <strong className="text-[#EF4444]">Resistance</strong>.
              </span>
            </div>
          ) : drawMode === "setup" ? (
            <div className="flex flex-wrap items-center gap-2 text-slate-200 font-mono tnum">
              <span className="px-1.5 py-0.5 rounded bg-[#1E7B85]/25 border border-[#2DD4BF]/40 text-[#2DD4BF] text-[10px] font-semibold font-sans">
                {!activeDraftSetup.entry
                  ? "1/3 Klik harga Entry"
                  : !activeDraftSetup.sl
                  ? "2/3 Klik Stop Loss"
                  : !activeDraftSetup.tp
                  ? "3/3 Klik Take Profit"
                  : "Setup R/R siap"}
              </span>
              <span className="text-[#2DD4BF]">
                E: {activeDraftSetup.entry ? formatNumber(activeDraftSetup.entry) : "—"}
              </span>
              <span className="text-[#F87171]">
                SL: {activeDraftSetup.sl ? formatNumber(activeDraftSetup.sl) : "—"}
              </span>
              <span className="text-[#22C55E]">
                TP: {activeDraftSetup.tp ? formatNumber(activeDraftSetup.tp) : "—"}
              </span>
              {activeDraftSetup.entry &&
                activeDraftSetup.sl &&
                activeDraftSetup.tp &&
                activeDraftSetup.entry > activeDraftSetup.sl &&
                activeDraftSetup.tp > activeDraftSetup.entry && (
                  <>
                    <span className="text-slate-300">
                      (1 :{" "}
                      {formatDesimal(
                        (activeDraftSetup.tp - activeDraftSetup.entry) /
                          (activeDraftSetup.entry - activeDraftSetup.sl),
                        2
                      )}
                      )
                    </span>
                    {onApplyTradeSetup && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyTradeSetup({
                            ticker,
                            entryPrice: activeDraftSetup.entry!,
                            stopLossPrice: activeDraftSetup.sl!,
                            takeProfitPrice: activeDraftSetup.tp!,
                            syncId: Date.now(),
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] font-sans font-bold text-[10.5px] transition"
                      >
                        Kirim ke Kalkulator Lot
                      </button>
                    )}
                  </>
                )}
              <button
                type="button"
                onClick={() =>
                  setDraftSetupState({ ticker, entry: undefined, sl: undefined, tp: undefined })
                }
                className="text-[10px] text-slate-400 hover:text-white underline font-sans"
              >
                Ulangi
              </button>
            </div>
          ) : (
            <span className="text-[10.5px] text-slate-400 font-mono">
              Level S/R ({ticker}):
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1 font-mono tnum">
            {tickerDrawings.map((line) => (
              <span
                key={line.id}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] ${
                  line.kind === "support"
                    ? "bg-[#22C55E]/12 border-[#22C55E]/35 text-[#22C55E]"
                    : line.kind === "resistance"
                    ? "bg-[#EF4444]/12 border-[#EF4444]/35 text-[#F87171]"
                    : "bg-amber-500/12 border-amber-500/35 text-amber-300"
                }`}
              >
                <span>
                  {line.kind === "support" ? "S" : line.kind === "resistance" ? "R" : "L"}{" "}
                  {formatNumber(line.price)}
                </span>
                <button
                  type="button"
                  onClick={() => removeChartDrawing(ticker, line.id)}
                  aria-label={`Hapus garis ${line.label} ${formatNumber(line.price)}`}
                  className="hover:text-white transition"
                >
                  <X className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              </span>
            ))}
            {tickerDrawings.length > 0 && (
              <button
                type="button"
                onClick={() => clearChartDrawings(ticker)}
                title={`Bersihkan semua garis S/R ${ticker}`}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-[#EF4444]/20 border border-white/[0.08] text-[10px] text-slate-400 hover:text-[#FCA5A5] font-sans transition"
              >
                <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Bersihkan</span>
              </button>
            )}
            {isAuthenticated && tickerDrawings.length > 0 && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-sans ${
                  syncStatus === "error"
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    : syncStatus === "saving"
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                    : "bg-[#1E7B85]/15 border-[#2DD4BF]/30 text-[#2DD4BF]"
                }`}
              >
                <Cloud className="w-2.5 h-2.5" aria-hidden="true" />
                <span>{syncStatus === "saving" ? "Menyimpan..." : "Cloud"}</span>
              </span>
            )}
            {drawMode !== "none" && (
              <button
                type="button"
                onClick={() => setDrawMode("none")}
                className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-slate-300 font-sans transition"
              >
                Selesai
              </button>
            )}
          </div>
        </div>
      )}

      {/* Peringatan jika terdeteksi selisih wajar antara bar riwayat dan harga live */}
      {priceConsistency.isNoticeable && priceConsistency.isConsistent && (
        <div className="bg-[#451A03]/80 border-b border-[#78350F] px-4 py-1.5 flex items-center justify-between text-[11px] text-[#FDE047] font-sans">
          <div className="flex items-center space-x-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
            <span>
              Perhatian: Harga bar terakhir riwayat ({formatRupiah(priceConsistency.lastClose)}) berselisih {formatPersen(priceConsistency.diffPct, 1)} dari harga quote ({formatRupiah(currentPrice || 0)}).
            </span>
          </div>
        </div>
      )}

      {/* Area Kanvas Lightweight Chart */}
      <div
        className={`relative w-full ${
          oscillatorCount >= 2
            ? isExpanded
              ? "h-[540px] sm:h-[600px]"
              : "h-[440px] sm:h-[500px]"
            : oscillatorCount === 1
            ? isExpanded
              ? "h-[460px] sm:h-[520px]"
              : "h-[360px] sm:h-[420px]"
            : isExpanded
            ? "h-[400px] sm:h-[460px]"
            : "h-[280px] sm:h-[340px]"
        } bg-[#111622]`}
      >
        {error || !priceConsistency.isConsistent || (points.length === 0 && !isLoading) ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#111622]">
            {!priceConsistency.isConsistent ? (
              <>
                <AlertTriangle className="w-7 h-7 text-[#EF4444] mb-2" />
                <p className="text-sm font-semibold text-slate-100 font-sans">
                  Inkonsistensi Data Riwayat Terdeteksi
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-md font-sans">
                  Harga penutupan riwayat ({formatRupiah(priceConsistency.lastClose)}) berselisih {formatPersen(priceConsistency.diffPct, 1)} dari harga live ({formatRupiah(currentPrice || 0)}). Grafik ditangguhkan demi akurasi tampilan.
                </p>
              </>
            ) : (
              <>
                <AlertCircle className="w-7 h-7 text-[#EAB308] mb-2" />
                <p className="text-sm font-semibold text-slate-100 font-sans">
                  {error || "Riwayat harga tidak tersedia saat ini"}
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm font-sans">
                  Gagal memuat data riwayat dari penyedia data. Header tetap menampilkan harga pasar terkini.
                </p>
              </>
            )}

            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3.5 flex items-center space-x-1.5 px-3 py-1.5 rounded bg-[#1E2736] hover:bg-[#2A374A] border border-[#2E3B52] text-xs font-sans text-slate-200 transition"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#1E7B85]" />
                <span>Coba Lagi</span>
              </button>
            )}
          </div>
        ) : (
          <div className="relative w-full h-full">
            <div
              ref={containerRef}
              className={`w-full h-full ${drawMode !== "none" ? "cursor-crosshair" : ""}`}
            />
            <canvas
              ref={vpCanvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            />
            <ChartHoverLinkBanner
              activeTicker={ticker}
              hoverPreviewQuotes={hoverPreviewQuotes}
              onSelectTicker={onSelectTicker}
            />
            {showVolumeProfile && vpSummary && !isComparisonMode && (
              <div className="pointer-events-none absolute top-2 left-2.5 z-20 inline-flex items-center gap-2 px-2 py-0.5 rounded bg-[#080A0F]/85 border border-white/[0.08] text-[10px] font-mono tnum text-slate-300 backdrop-blur-xs">
                <span className="text-[#F59E0B] font-semibold">
                  POC {formatNumber(Math.round(vpSummary.pocPrice))}
                </span>
                <span className="text-slate-500">·</span>
                <span>
                  VA {formatNumber(Math.round(vpSummary.valPrice))}–
                  {formatNumber(Math.round(vpSummary.vahPrice))}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Catatan Kaki Sumber Data */}
      <div className="px-4 py-2 bg-[#0C1017] border-t border-[#1E2736] flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-400 gap-1 font-sans">
        <div>
          {provider === "yahoo" && !isFallback && priceConsistency.isConsistent && points.length > 0 ? (
            <span className="text-slate-400">
              Sumber: <strong className="text-slate-200">Yahoo Finance (tidak resmi)</strong> · Tertunda ~10 menit ·{" "}
              <span className="text-slate-300">
                {timeframe === "15m" ? "Bar 15m + sinkron tick 60d" : "Sinkron tick 60d"}
              </span>
            </span>
          ) : provider === "yahoo" && (isFallback || !priceConsistency.isConsistent || points.length === 0) ? (
            <span className="text-amber-400">
              *Data riwayat Yahoo Finance sedang tidak tersedia untuk periode ini.
            </span>
          ) : (
            <span>
              *Data historis ilustrasi untuk riset tampilan grafik dan pengujian strategi.
            </span>
          )}
        </div>
        {lastUpdated && (
          <div className="font-mono text-slate-400 tnum">
            Diperbarui: {lastUpdated}
          </div>
        )}
      </div>
    </div>
  );
};
