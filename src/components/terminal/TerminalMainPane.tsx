"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { STOCKS_DATA, HISTORICAL_SERIES, IHSG_HISTORICAL } from "@/data/stocksData";
import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import {
  getChartPrefsServerSnapshot,
  parseChartPreferencesJson,
  readChartPrefsStorageSnapshot,
  resolveEffectiveTimeframe,
  subscribeChartPrefsStorage,
  updateChartPreferencesStorage,
} from "@/lib/chart-prefs";
import {
  formatNumber,
  formatMultiple,
  formatPersen,
  formatRupiah,
  parseFormattedNumber,
} from "@/lib/format";
import {
  aggregateHistoryToQuarterly,
  mapIllustrativeToDcaPoints,
  runQuarterlyDcaSimulation,
} from "@/lib/dca-simulator";
import { filterNewsByTicker } from "@/lib/news-brief";
import { computeHistoricalPeBands } from "@/lib/valuation-bands";
import {
  Layers,
  Calculator,
  Info,
  ArrowLeft,
  X,
  ExternalLink,
  Newspaper,
  GitCompareArrows,
  Compass,
  PieChart,
  SlidersHorizontal,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { buildStockResearchMarkdown } from "@/lib/research-export";
import {
  computeValuationGaugePosition,
  evaluateStockHealthPillars,
  type StockHealthPillar,
} from "@/lib/stock-health";
import {
  INDONESIA_RISK_FREE_RATE_PCT,
  evaluateQuantScorecard,
} from "@/lib/quant-scoring";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import { LightweightPriceChart } from "./LightweightPriceChart";
import { StockCompareTab } from "./StockCompareTab";
import { StockAllocationTab } from "./StockAllocationTab";
import { TerminalAssetHeader } from "./TerminalAssetHeader";
import { StockValuationTab } from "./StockValuationTab";
import { StockDcaSimulatorTab } from "./StockDcaSimulatorTab";
import { StrategyReplayPanel } from "./StrategyReplayPanel";
import { StockFundamentalTab } from "./StockFundamentalTab";
import { StockNewsTab } from "./StockNewsTab";
import { IdxScreenerPane } from "./IdxScreenerPane";

const TimeMachine3DPane = dynamic(
  () => import("./TimeMachine3DPane").then((m) => m.TimeMachine3DPane),
  {
    ssr: false,
    loading: () => (
      <div className="p-4">
        <div className="h-[465px] rounded-xl bg-[#080A0F] border border-white/[0.08] flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
          <div className="w-7 h-7 rounded-full border-2 border-[#2DD4BF]/30 border-t-[#2DD4BF] animate-spin" />
          <span>Menyiapkan kanvas Time Machine 3D WebGL...</span>
        </div>
      </div>
    ),
  }
);
import { SPRING_SNAP, TerminalSpotlightCard } from "./terminalMotion";
import {
  evaluateTargetBuyStatus,
  MAX_WATCHLIST_NOTE_LENGTH,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import type { ComparableStockMetrics } from "@/lib/compare";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  getLiveMarketNews,
  getStockProfile,
  MarketHistoryPoint,
  MarketQuote,
  MarketProvider,
  StockProfileData,
} from "@/lib/market-data";
import { MarketStatus } from "@/lib/market-hours";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export interface CustomStockAiMetrics {
  ticker: string;
  sector?: string;
  roe?: number;
  der?: number;
  historicalPeMean?: number;
  targetMeanPrice?: number;
}

interface TerminalMainPaneProps {
  selectedTicker: string;
  originLiveNews?: LiveMarketNewsItem | null;
  liveNewsItems?: LiveMarketNewsItem[];
  onSelectTicker?: (ticker: string) => void;
  onBackToLiveNews?: () => void;
  onCloseOriginPanel?: () => void;
  onAskAiStock?: (ticker: string) => void;
  onAskAiTerminalNews?: (item: LiveMarketNewsItem) => void;
  onAskAiCompare?: (tickers: string[]) => void;
  onAskAiAllocation?: (allocationSummary: string) => void;
  onCustomAiMetrics?: (metrics: CustomStockAiMetrics | null) => void;
  onActiveHistoryChange?: (ticker: string, points: MarketHistoryPoint[]) => void;
  isInWatchlist?: boolean;
  isWatchlistFull?: boolean;
  onToggleWatchlist?: (ticker: string) => void;
  quote?: MarketQuote;
  allQuotes?: Record<string, MarketQuote>;
  customWatchlist?: string[];
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  onSaveWatchlistMeta?: (ticker: string, meta: WatchlistEntryMeta | null) => void;
  isQuickRailOpen?: boolean;
  onToggleQuickRail?: () => void;
  provider?: MarketProvider;
  marketStatus?: MarketStatus;
  syncedTradeSetup?: TimeMachineTradeSetup | null;
  onApplySetupToRiskDesk?: (setup: TimeMachineTradeSetup) => void;
  tabJumpSignal?: { tab: TerminalTab; seq: number } | null;
  macroTickers?: readonly MarketTickerItem[];
  onOpenCanvas?: () => void;
}

export type TerminalTab =
  | "valuation"
  | "simulator"
  | "timemachine"
  | "fundamental"
  | "screener"
  | "news"
  | "compare"
  | "allocation";

export const TerminalMainPane: React.FC<TerminalMainPaneProps> = ({
  selectedTicker,
  originLiveNews = null,
  liveNewsItems = [],
  onSelectTicker,
  onBackToLiveNews,
  onCloseOriginPanel,
  onAskAiStock,
  onAskAiTerminalNews,
  onAskAiCompare,
  onAskAiAllocation,
  onCustomAiMetrics,
  onActiveHistoryChange,
  isInWatchlist = false,
  isWatchlistFull = false,
  onToggleWatchlist,
  quote,
  allQuotes,
  customWatchlist = [],
  watchlistNotes = {},
  onSaveWatchlistMeta,
  isQuickRailOpen = false,
  onToggleQuickRail,
  provider = "illustrative",
  marketStatus,
  syncedTradeSetup = null,
  onApplySetupToRiskDesk,
  tabJumpSignal = null,
  macroTickers = [],
  onOpenCanvas,
}) => {
  const [riskFreeRatePct, setRiskFreeRatePct] = useState<number>(INDONESIA_RISK_FREE_RATE_PCT);
  const [manualTabState, setManualTabState] = useState<{
    tab: TerminalTab;
    forJumpSeq: number;
  }>({ tab: "valuation", forJumpSeq: 0 });
  const activeJumpSeq = tabJumpSignal?.seq ?? 0;
  const activeTab: TerminalTab =
    tabJumpSignal && manualTabState.forJumpSeq !== activeJumpSeq
      ? tabJumpSignal.tab
      : manualTabState.tab;
  const setActiveTab = useCallback(
    (tab: TerminalTab) => {
      setManualTabState({ tab, forJumpSeq: activeJumpSeq });
    },
    [activeJumpSeq]
  );
  const [isMarketStatsOpen, setIsMarketStatsOpen] = useState<boolean>(false);
  const [simulatorSubMode, setSimulatorSubMode] = useState<"dca" | "replay">("dca");
  const tabsDeckRef = useRef<HTMLDivElement | null>(null);
  const chartPrefsJson = useSyncExternalStore(
    subscribeChartPrefsStorage,
    readChartPrefsStorageSnapshot,
    getChartPrefsServerSnapshot
  );
  const chartPrefs = useMemo(
    () => parseChartPreferencesJson(chartPrefsJson),
    [chartPrefsJson]
  );
  const chartTf = resolveEffectiveTimeframe(chartPrefs, provider);

  const [historyPoints, setHistoryPoints] = useState<MarketHistoryPoint[]>(() =>
    provider === "yahoo" ? [] : getIllustrativeHistoryPoints(selectedTicker, chartTf)
  );
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(provider === "yahoo");
  const [isHistoryFallback, setIsHistoryFallback] = useState<boolean>(provider === "illustrative");
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [retryTrigger, setRetryTrigger] = useState<number>(0);
  const [dailyCalibration, setDailyCalibration] = useState<{
    ticker: string;
    points: MarketHistoryPoint[];
  } | null>(null);

  const handleRetry = useCallback(() => {
    setIsHistoryLoading(true);
    setHistoryError(null);
    setRetryTrigger((c) => c + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const applyHistoryResponse = (
      res: { points: MarketHistoryPoint[]; isFallback: boolean },
      silent: boolean
    ) => {
      if (cancelled) return;
      if (provider === "yahoo") {
        // Jika mode Yahoo aktif: JANGAN PERNAH mencampur data ilustrasi di bawah harga live!
        if (res.points.length === 0 || res.isFallback) {
          if (!silent) {
            setHistoryPoints([]);
            setHistoryError("Riwayat harga tidak tersedia saat ini dari penyedia data.");
            onActiveHistoryChange?.(selectedTicker, []);
          }
        } else {
          setHistoryPoints(res.points);
          setHistoryError(null);
          onActiveHistoryChange?.(selectedTicker, res.points);
          if (chartTf !== "15m" && chartTf !== "5Th" && chartTf !== "Semua") {
            setDailyCalibration({ ticker: selectedTicker, points: res.points });
          }
        }
      } else {
        // Mode illustrative
        const nextPoints =
          res.points.length > 0
            ? res.points
            : getIllustrativeHistoryPoints(selectedTicker, chartTf);
        setHistoryPoints(nextPoints);
        setHistoryError(null);
        onActiveHistoryChange?.(selectedTicker, nextPoints);
      }
      if (!silent || !res.isFallback) {
        setIsHistoryFallback(res.isFallback);
      }
      if (!silent) {
        setIsHistoryLoading(false);
      }
    };

    getHistory(selectedTicker, chartTf)
      .then((res) => applyHistoryResponse(res, false))
      .catch((err) => {
        if (!cancelled) {
          console.warn("[TerminalMainPane] getHistory failed:", err);
          if (provider === "yahoo") {
            setHistoryPoints([]);
            setHistoryError("Koneksi ke penyedia data gagal. Silakan coba lagi.");
            onActiveHistoryChange?.(selectedTicker, []);
          } else {
            const fallbackPts = getIllustrativeHistoryPoints(selectedTicker, chartTf);
            setHistoryPoints(fallbackPts);
            onActiveHistoryChange?.(selectedTicker, fallbackPts);
          }
          setIsHistoryFallback(true);
          setIsHistoryLoading(false);
        }
      });

    // Polling latar senyap untuk grafik intraday (60d) & harian (180d) saat bursa BEI buka & tab aktif
    const shouldBackgroundPoll = provider === "yahoo" && Boolean(marketStatus?.isOpen);
    const pollMs = chartTf === "15m" ? 60_000 : 180_000;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const triggerSilentRefresh = () => {
      if (cancelled || document.visibilityState !== "visible") return;
      getHistory(selectedTicker, chartTf)
        .then((res) => applyHistoryResponse(res, true))
        .catch(() => {
          // Abaikan error polling latar agar grafik existing tetap utuh
        });
    };

    if (shouldBackgroundPoll) {
      intervalId = setInterval(triggerSilentRefresh, pollMs);
      document.addEventListener("visibilitychange", triggerSilentRefresh);
    }

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (shouldBackgroundPoll) {
        document.removeEventListener("visibilitychange", triggerSilentRefresh);
      }
    };
  }, [selectedTicker, chartTf, provider, retryTrigger, marketStatus?.isOpen, onActiveHistoryChange]);

  const activeLiveOrigin = originLiveNews;

  const otherSupportedTickers = useMemo(() => {
    const supported = new Set(["ADRO", "ANTM", "ASII", "BBCA", "BBRI", "BMRI", "ICBP", "MEDC", "TLKM"]);
    const rawTickers = activeLiveOrigin ? activeLiveOrigin.tickers : [];
    const tickers = rawTickers.filter((t) => {
      if (t === selectedTicker) return false;
      return provider === "yahoo" ? /^[A-Z]{4}$/.test(t) : supported.has(t);
    });
    return Array.from(new Set(tickers));
  }, [activeLiveOrigin, selectedTicker, provider]);

  // DCA Simulator inputs (Quarterly frequency)
  const [quarterlyDCA, setQuarterlyDCA] = useState<number>(3000000); // Rp 3.000.000/kuartal (~1jt/bln)
  const [initialCapital, setInitialCapital] = useState<number>(0);
  const [simStartYear, setSimStartYear] = useState<string>("2020");
  const [reinvestDividends, setReinvestDividends] = useState<boolean>(true);
  const [simSourcePref, setSimSourcePref] = useState<"auto" | "illustrative">("auto");
  const [simRetryCount, setSimRetryCount] = useState<number>(0);
  const [simYahooData, setSimYahooData] = useState<{
    ticker: string;
    stockPoints: MarketHistoryPoint[];
    ihsgPoints: MarketHistoryPoint[];
    error: string | null;
  }>({
    ticker: "",
    stockPoints: [],
    ihsgPoints: [],
    error: null,
  });

  // Raw string states for inputs with thousand separators
  const [dcaInputStr, setDcaInputStr] = useState<string>("3.000.000");
  const [lumpSumInputStr, setLumpSumInputStr] = useState<string>("0");

  const useYahooSimulator = provider === "yahoo" && simSourcePref === "auto";
  const isSimLoading =
    useYahooSimulator &&
    activeTab === "simulator" &&
    simYahooData.ticker !== selectedTicker &&
    simYahooData.error === null;

  const handleSimRetry = useCallback(() => {
    setSimYahooData({
      ticker: "",
      stockPoints: [],
      ihsgPoints: [],
      error: null,
    });
    setSimRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (!useYahooSimulator || activeTab !== "simulator") return;
    if (simYahooData.ticker === selectedTicker && !simYahooData.error) return;

    let cancelled = false;
    const stockFullPromise: Promise<{ points: MarketHistoryPoint[]; isFallback: boolean }> =
      chartTf === "Semua" && historyPoints.length > 0 && !isHistoryFallback && !historyError
        ? Promise.resolve({
            points: historyPoints,
            isFallback: false,
          })
        : getHistory(selectedTicker, "Semua");

    Promise.all([stockFullPromise, getHistory("IHSG", "Semua")])
      .then(([stockRes, ihsgRes]) => {
        if (cancelled) return;
        if (
          stockRes.points.length === 0 ||
          stockRes.isFallback ||
          ihsgRes.points.length === 0 ||
          ihsgRes.isFallback
        ) {
          setSimYahooData({
            ticker: selectedTicker,
            stockPoints: [],
            ihsgPoints: [],
            error: "Riwayat historis saham atau acuan IHSG tidak tersedia saat ini dari Yahoo Finance.",
          });
        } else {
          setSimYahooData({
            ticker: selectedTicker,
            stockPoints: stockRes.points,
            ihsgPoints: ihsgRes.points,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn("[TerminalMainPane] Simulator history fetch failed:", err);
        setSimYahooData({
          ticker: selectedTicker,
          stockPoints: [],
          ihsgPoints: [],
          error: "Gagal memuat data historis simulasi dari penyedia data.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    useYahooSimulator,
    activeTab,
    selectedTicker,
    simRetryCount,
    chartTf,
    historyPoints,
    isHistoryFallback,
    historyError,
    simYahooData.ticker,
    simYahooData.error,
  ]);

  const curatedStock = useMemo(() => {
    return STOCKS_DATA.find((s) => s.ticker === selectedTicker) || null;
  }, [selectedTicker]);

  const [customAnalysisState, setCustomAnalysisState] = useState<{
    ticker: string;
    profile: StockProfileData | null;
    bandPoints: MarketHistoryPoint[];
  }>({ ticker: "", profile: null, bandPoints: [] });

  useEffect(() => {
    if (provider !== "yahoo") return;
    let cancelled = false;

    const tasks: [
      Promise<StockProfileData | null>,
      Promise<{ points: MarketHistoryPoint[]; isFallback: boolean } | null>
    ] = [
      getStockProfile(selectedTicker),
      curatedStock ? Promise.resolve(null) : getHistory(selectedTicker, "5Th"),
    ];

    Promise.allSettled(tasks).then(([profileRes, histRes]) => {
      if (cancelled) return;
      const profile = profileRes.status === "fulfilled" ? profileRes.value : null;
      const histVal = histRes.status === "fulfilled" ? histRes.value : null;
      const bandPoints = histVal && !histVal.isFallback ? histVal.points : [];

      setCustomAnalysisState({
        ticker: selectedTicker,
        profile,
        bandPoints,
      });

      if (!curatedStock) {
        const resolvedEps =
          (quote?.eps && quote.eps > 0 ? quote.eps : undefined) ??
          (profile?.eps && profile.eps > 0 ? profile.eps : undefined) ??
          0;
        const bands = computeHistoricalPeBands(bandPoints, resolvedEps);

        onCustomAiMetrics?.({
          ticker: selectedTicker,
          sector: profile?.sector,
          roe: profile?.roe,
          der: profile?.der,
          historicalPeMean: bands?.historicalPeMean,
          targetMeanPrice: bands?.targetMeanPrice,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [curatedStock, provider, selectedTicker, quote?.eps, onCustomAiMetrics]);

  const liveProfileForTicker =
    customAnalysisState.ticker === selectedTicker ? customAnalysisState.profile : null;
  const customProfile = !curatedStock ? liveProfileForTicker : null;

  const customBandPoints = useMemo(
    () =>
      !curatedStock && customAnalysisState.ticker === selectedTicker
        ? customAnalysisState.bandPoints
        : [],
    [curatedStock, customAnalysisState, selectedTicker]
  );

  const hasCuratedBands = Boolean(curatedStock);

  const stock = useMemo(() => {
    if (curatedStock) {
      return {
        ...curatedStock,
        roe:
          provider === "yahoo" && liveProfileForTicker?.roe !== undefined
            ? liveProfileForTicker.roe
            : curatedStock.roe,
        der:
          provider === "yahoo" && liveProfileForTicker?.der !== undefined
            ? liveProfileForTicker.der
            : curatedStock.der,
        payoutRatio:
          provider === "yahoo" && liveProfileForTicker?.payoutRatio !== undefined
            ? liveProfileForTicker.payoutRatio
            : curatedStock.payoutRatio,
        hasLiveRoe: Boolean(provider === "yahoo" && liveProfileForTicker?.hasLiveRoe),
        hasLiveDer: Boolean(provider === "yahoo" && liveProfileForTicker?.hasLiveDer),
        hasLivePayout: Boolean(provider === "yahoo" && liveProfileForTicker?.hasLivePayout),
        financialCurrency: liveProfileForTicker?.financialCurrency ?? quote?.financialCurrency,
        financialHistoryAnnual: liveProfileForTicker?.financialHistoryAnnual,
        financialHistoryQuarterly: liveProfileForTicker?.financialHistoryQuarterly,
        analystConsensus: liveProfileForTicker?.analystConsensus,
        calendarEvents: liveProfileForTicker?.calendarEvents,
      };
    }
    const universeFallback = IDX_UNIVERSE_BY_TICKER.get(selectedTicker);
    return {
      ticker: selectedTicker,
      name: customProfile?.name || quote?.name || universeFallback?.name || `${selectedTicker} Tbk`,
      sector: customProfile?.sector || universeFallback?.sector || "Bursa Efek Indonesia",
      subsector: customProfile?.subsector || "Saham Tercatat BEI",
      currentPrice:
        customProfile?.currentPrice ??
        quote?.price ??
        (provider !== "yahoo" ? universeFallback?.fallback.price : undefined) ??
        0,
      change1D:
        customProfile?.changePercent ??
        quote?.changePercent ??
        (provider !== "yahoo" ? universeFallback?.fallback.changePercent : undefined) ??
        0,
      marketCapTrillion:
        customProfile?.marketCapTrillion ??
        quote?.marketCapTrillion ??
        (provider !== "yahoo" ? universeFallback?.fallback.marketCapTrillion : undefined) ??
        0,
      peRatio:
        customProfile?.peRatio ??
        quote?.peRatio ??
        (provider !== "yahoo" ? universeFallback?.fallback.peRatio : undefined) ??
        0,
      historicalPeMean: 0,
      peSd1Plus: 0,
      peSd1Minus: 0,
      peSd2Plus: 0,
      peSd2Minus: 0,
      pbvRatio:
        customProfile?.pbvRatio ??
        quote?.pbvRatio ??
        (provider !== "yahoo" ? universeFallback?.fallback.pbvRatio : undefined) ??
        0,
      historicalPbvMean: 0,
      roe:
        customProfile?.roe ?? (provider !== "yahoo" ? universeFallback?.fallback.roe : undefined),
      der:
        customProfile?.der ?? (provider !== "yahoo" ? universeFallback?.fallback.der : undefined),
      dividendYield:
        customProfile?.dividendYield ??
        quote?.dividendYield ??
        (provider !== "yahoo" ? universeFallback?.fallback.dividendYield : undefined) ??
        0,
      payoutRatio: customProfile?.payoutRatio,
      hasLiveRoe: Boolean(customProfile?.hasLiveRoe),
      hasLiveDer: Boolean(customProfile?.hasLiveDer),
      hasLivePayout: Boolean(customProfile?.hasLivePayout),
      financialCurrency: customProfile?.financialCurrency ?? quote?.financialCurrency,
      financialHistoryAnnual: customProfile?.financialHistoryAnnual,
      financialHistoryQuarterly: customProfile?.financialHistoryQuarterly,
      analystConsensus: customProfile?.analystConsensus,
      calendarEvents: customProfile?.calendarEvents,
      description:
        customProfile?.description ||
        (provider === "yahoo"
          ? `Emiten ${selectedTicker}.JK yang diperdagangkan di Bursa Efek Indonesia melalui Yahoo Finance.`
          : universeFallback
          ? `Emiten ${universeFallback.name} (${selectedTicker}) pada semesta LQ45 BEI — mode data ilustrasi (aktifkan Yahoo Finance untuk kutipan live).`
          : `Emiten ${selectedTicker}.JK pada Bursa Efek Indonesia — mode data ilustrasi hanya memuat profil kurasi & semesta LQ45 (aktifkan MARKET_DATA_PROVIDER=yahoo untuk metrik live emiten ini).`),
      strengths: [] as string[],
      risks: [] as string[],
    };
  }, [curatedStock, customProfile, liveProfileForTicker, provider, quote, selectedTicker]);

  // P/E Band and Fair Value Calculations (Live Yahoo apabila tersedia, fallback ke acuan ilustrasi)
  const isLiveValuation = Boolean(
    provider === "yahoo" && ((quote && !quote.isFallback) || customProfile?.isLive)
  );
  const activePrice =
    (quote?.price && quote.price > 0 ? quote.price : undefined) ??
    (customProfile?.currentPrice && customProfile.currentPrice > 0
      ? customProfile.currentPrice
      : undefined) ??
    stock.currentPrice;

  const fallbackEps =
    curatedStock && curatedStock.peRatio > 0
      ? curatedStock.currentPrice / curatedStock.peRatio
      : 0;
  const activeEps =
    (isLiveValuation && quote?.eps && quote.eps > 0 ? quote.eps : undefined) ??
    (customProfile?.eps && customProfile.eps > 0 ? customProfile.eps : undefined) ??
    fallbackEps;

  const fallbackBvps =
    curatedStock && curatedStock.pbvRatio > 0
      ? curatedStock.currentPrice / curatedStock.pbvRatio
      : 0;
  const activeBvps =
    (isLiveValuation && quote?.bvps && quote.bvps > 0 ? quote.bvps : undefined) ??
    (customProfile?.bvps && customProfile.bvps > 0 ? customProfile.bvps : undefined) ??
    fallbackBvps;

  const activePe =
    (isLiveValuation && quote?.peRatio && quote.peRatio > 0 ? quote.peRatio : undefined) ??
    (customProfile?.peRatio && customProfile.peRatio > 0 ? customProfile.peRatio : undefined) ??
    (activeEps > 0 && activePrice > 0 ? activePrice / activeEps : stock.peRatio);

  const activePbv =
    (isLiveValuation && quote?.pbvRatio && quote.pbvRatio > 0 ? quote.pbvRatio : undefined) ??
    (customProfile?.pbvRatio && customProfile.pbvRatio > 0 ? customProfile.pbvRatio : undefined) ??
    (activeBvps > 0 && activePrice > 0 ? activePrice / activeBvps : stock.pbvRatio);

  const activeDivYield =
    (isLiveValuation && quote?.dividendYield !== undefined && quote.dividendYield >= 0
      ? quote.dividendYield
      : undefined) ??
    (customProfile?.dividendYield !== undefined ? customProfile.dividendYield : undefined) ??
    stock.dividendYield;

  const dynamicPeBands = useMemo(() => {
    if (curatedStock) return null;
    return computeHistoricalPeBands(customBandPoints, activeEps);
  }, [curatedStock, customBandPoints, activeEps]);

  const effectiveBands = useMemo(() => {
    if (curatedStock && curatedStock.historicalPeMean > 0 && activeEps > 0) {
      return {
        kind: "curated" as const,
        historicalPeMean: curatedStock.historicalPeMean,
        peSd1Plus: curatedStock.peSd1Plus,
        peSd1Minus: curatedStock.peSd1Minus,
        peSd2Plus: curatedStock.peSd2Plus,
        peSd2Minus: curatedStock.peSd2Minus,
        targetMeanPrice: Math.round(activeEps * curatedStock.historicalPeMean),
        targetSd1PlusPrice: Math.round(activeEps * curatedStock.peSd1Plus),
        targetSd1MinusPrice: Math.round(activeEps * curatedStock.peSd1Minus),
        targetSd2PlusPrice: Math.round(activeEps * curatedStock.peSd2Plus),
        targetSd2MinusPrice: Math.round(activeEps * curatedStock.peSd2Minus),
        sampleCount: 0,
      };
    }
    if (!curatedStock && dynamicPeBands) {
      return {
        kind: "dynamic" as const,
        ...dynamicPeBands,
      };
    }
    return null;
  }, [curatedStock, activeEps, dynamicPeBands]);

  const targetMeanPrice = effectiveBands?.targetMeanPrice ?? 0;
  const targetSd1MinusPrice = effectiveBands?.targetSd1MinusPrice ?? 0;
  const targetSd2MinusPrice = effectiveBands?.targetSd2MinusPrice ?? 0;
  const targetSd1PlusPrice = effectiveBands?.targetSd1PlusPrice ?? 0;
  const targetSd2PlusPrice = effectiveBands?.targetSd2PlusPrice ?? 0;

  const grahamNumber =
    activeEps > 0 && activeBvps > 0
      ? Math.round(Math.sqrt(22.5 * activeEps * activeBvps))
      : 0;
  const grahamUpside =
    grahamNumber > 0 && activePrice > 0
      ? ((grahamNumber - activePrice) / activePrice) * 100
      : 0;
  const meanUpside =
    effectiveBands && targetMeanPrice > 0 && activePrice > 0
      ? ((targetMeanPrice - activePrice) / activePrice) * 100
      : 0;

  const quantScorecard = useMemo(
    () =>
      evaluateQuantScorecard({
        ticker: selectedTicker,
        sector: stock.sector,
        currentPrice: activePrice,
        peRatio: activePe > 0 ? activePe : undefined,
        pbvRatio: activePbv > 0 ? activePbv : undefined,
        eps: activeEps > 0 ? activeEps : undefined,
        bvps: activeBvps > 0 ? activeBvps : undefined,
        roe: stock.roe,
        der: stock.der,
        dividendYield: activeDivYield >= 0 ? activeDivYield : undefined,
        payoutRatio: stock.payoutRatio,
        historicalPeMean: effectiveBands?.historicalPeMean,
        historicalPbvMean: stock.historicalPbvMean > 0 ? stock.historicalPbvMean : undefined,
        isLive: isLiveValuation,
        riskFreeRatePct,
      }),
    [
      selectedTicker,
      stock.sector,
      stock.roe,
      stock.der,
      stock.payoutRatio,
      stock.historicalPbvMean,
      activePrice,
      activePe,
      activePbv,
      activeEps,
      activeBvps,
      activeDivYield,
      effectiveBands?.historicalPeMean,
      isLiveValuation,
      riskFreeRatePct,
    ]
  );

  const activeEntryMeta = watchlistNotes[selectedTicker];
  const targetBuyEval = evaluateTargetBuyStatus(activePrice, activeEntryMeta?.targetBuyPrice);

  const [targetEditorState, setTargetEditorState] = useState<{
    isOpen: boolean;
    ticker: string;
    priceStr: string;
    noteStr: string;
  }>({ isOpen: false, ticker: "", priceStr: "", noteStr: "" });
  const [copiedResearchTicker, setCopiedResearchTicker] = useState<string | null>(null);

  const isTargetEditorOpen =
    targetEditorState.isOpen && targetEditorState.ticker === selectedTicker;

  const handleToggleTargetEditor = () => {
    if (isTargetEditorOpen) {
      setTargetEditorState((prev) => ({ ...prev, isOpen: false }));
      return;
    }
    setTargetEditorState({
      isOpen: true,
      ticker: selectedTicker,
      priceStr: activeEntryMeta?.targetBuyPrice
        ? formatNumber(activeEntryMeta.targetBuyPrice)
        : "",
      noteStr: activeEntryMeta?.note || "",
    });
  };

  const handleTargetPriceInput = (rawVal: string) => {
    const parsed = parseFormattedNumber(rawVal);
    setTargetEditorState((prev) => ({
      ...prev,
      priceStr: parsed > 0 ? formatNumber(parsed) : "",
    }));
  };

  const handleSaveTargetEditor = () => {
    const parsedPrice = parseFormattedNumber(targetEditorState.priceStr);
    const cleanedNote = targetEditorState.noteStr.trim().slice(0, MAX_WATCHLIST_NOTE_LENGTH);
    if (parsedPrice <= 0 && !cleanedNote) {
      onSaveWatchlistMeta?.(selectedTicker, null);
    } else {
      onSaveWatchlistMeta?.(selectedTicker, {
        ...(parsedPrice > 0 ? { targetBuyPrice: parsedPrice } : {}),
        ...(cleanedNote ? { note: cleanedNote } : {}),
      });
    }
    setTargetEditorState((prev) => ({ ...prev, isOpen: false }));
  };

  const primaryComparableMetrics: ComparableStockMetrics = useMemo(
    () => ({
      ticker: stock.ticker,
      name: stock.name,
      sector: stock.sector,
      price: activePrice,
      changePercent: quote?.changePercent ?? stock.change1D,
      peRatio: activePe,
      pbvRatio: activePbv,
      dividendYield: activeDivYield,
      roe: stock.roe,
      der: stock.der,
      marketCapTrillion: quote?.marketCapTrillion ?? stock.marketCapTrillion,
      targetBuyPrice: activeEntryMeta?.targetBuyPrice,
      isLive: isLiveValuation,
    }),
    [
      stock,
      activePrice,
      quote,
      activePe,
      activePbv,
      activeDivYield,
      activeEntryMeta?.targetBuyPrice,
      isLiveValuation,
    ]
  );

  // Valuation Diagnosis: Computed dynamically from active P/E position vs curated or 5Y estimated bands
  const valuationDiagnosis = useMemo(() => {
    if (!effectiveBands || activePe <= 0) {
      return {
        label: activePe > 0 ? `P/E Live ${formatMultiple(activePe, 1)}` : "Emiten Kustom BEI",
        color: "text-[#2DD4BF] bg-[#115E59]/40 border-[#14B8A6]/60 font-medium",
        verdict: activePe > 0
          ? `Emiten kustom ${stock.ticker} diperdagangkan pada rasio P/E TTM ${formatMultiple(activePe, 1)} dan PBV ${activePbv > 0 ? formatMultiple(activePbv, 2) : "-"} (Yahoo Finance). Data riwayat 5 tahun atau EPS belum cukup untuk membentuk pita deviasi.`
          : `Data rasio P/E untuk emiten kustom ${stock.ticker} tidak tersedia atau negatif pada periode TTM terakhir.`,
      };
    }

    const pe = activePe;
    const mean = effectiveBands.historicalPeMean;
    const sd1Minus = effectiveBands.peSd1Minus;
    const sd2Minus = effectiveBands.peSd2Minus;
    const sd1Plus = effectiveBands.peSd1Plus;
    const priceSourceLabel = isLiveValuation ? "harga Yahoo Finance" : "harga acuan ilustrasi";
    const bandLabel =
      effectiveBands.kind === "dynamic" ? "estimasi rerata 5Th" : "rerata historis";

    const diffPercent = ((pe - mean) / mean) * 100;
    const absDiff = Math.abs(diffPercent);

    if (pe <= sd2Minus) {
      return {
        label: "Diskon ekstrim (di bawah -2 SD)",
        color: "text-[#34D399] bg-[#064E3B] border-[#059669] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada di bawah batas -2 SD (${formatMultiple(sd2Minus, 1)}), ${formatPersen(absDiff, 1)} di bawah ${bandLabel} (${formatMultiple(mean, 1)}). Area deviasi terendah secara komparatif.`
      };
    } else if (pe <= sd1Minus) {
      return {
        label: "Undervalued (antara -2 SD dan -1 SD)",
        color: "text-[#34D399] bg-[#064E3B] border-[#059669] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada pada rentang deviasi rendah (${formatMultiple(sd2Minus, 1)} – ${formatMultiple(sd1Minus, 1)}), ${formatPersen(absDiff, 1)} di bawah ${bandLabel} (${formatMultiple(mean, 1)}).`
      };
    } else if (pe <= mean) {
      return {
        label: "Valuasi wajar (antara -1 SD dan rerata)",
        color: "text-[#2DD4BF] bg-[#115E59]/50 border-[#14B8A6] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada mendekati ${bandLabel} (${formatMultiple(mean, 1)}), ${formatPersen(absDiff, 1)} di bawah titik tengah.`
      };
    } else if (pe <= sd1Plus) {
      return {
        label: "Cukup premium (antara rerata dan +1 SD)",
        color: "text-[#FDE047] bg-[#78350F] border-[#D97706] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada ${formatPersen(absDiff, 1)} di atas ${bandLabel} (${formatMultiple(mean, 1)}), berada di bawah batas atas +1 SD (${formatMultiple(sd1Plus, 1)}).`
      };
    } else {
      return {
        label: "Overvalued (di atas +1 SD)",
        color: "text-[#F87171] bg-[#7F1D1D] border-[#DC2626] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) melampaui batas deviasi atas +1 SD (${formatMultiple(sd1Plus, 1)}), ${formatPersen(absDiff, 1)} di atas ${bandLabel} (${formatMultiple(mean, 1)}).`
      };
    }
  }, [effectiveBands, stock.ticker, activePe, activePbv, activePrice, isLiveValuation]);

  const handleCopyResearch = async () => {
    if (activePrice <= 0) return;
    const targetTicker = stock.ticker;
    const markdown = buildStockResearchMarkdown({
      ticker: stock.ticker,
      name: stock.name,
      sector: stock.sector,
      price: activePrice,
      changePercent: quote?.changePercent ?? stock.change1D,
      sourceLabel: isLiveValuation ? "Yahoo Finance" : "Data Ilustrasi",
      updatedAt: quote?.lastUpdated || marketStatus?.formattedTime,
      valuationLabel: valuationDiagnosis.label,
      valuationVerdict: valuationDiagnosis.verdict,
      peRatio: activePe,
      pbvRatio: activePbv,
      dividendYield: activeDivYield,
      roe: stock.roe,
      der: stock.der,
      marketCapTrillion: quote?.marketCapTrillion ?? stock.marketCapTrillion,
      payoutRatio: hasCuratedBands ? stock.payoutRatio : undefined,
      grahamNumber,
      grahamUpsidePct: grahamNumber > 0 && activePrice > 0 ? grahamUpside : undefined,
      bands: effectiveBands
        ? {
            kind: effectiveBands.kind,
            historicalPeMean: effectiveBands.historicalPeMean,
            peSd1Minus: effectiveBands.peSd1Minus,
            peSd2Minus: effectiveBands.peSd2Minus,
            targetMeanPrice,
            targetSd1MinusPrice,
            targetSd2MinusPrice,
            meanUpsidePct: meanUpside,
          }
        : null,
      targetBuyPrice: activeEntryMeta?.targetBuyPrice,
      note: activeEntryMeta?.note,
    });

    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedResearchTicker(targetTicker);
      setTimeout(() => {
        setCopiedResearchTicker((cur) => (cur === targetTicker ? null : cur));
      }, 2000);
    } catch {
      // Abaikan jika Clipboard API tidak tersedia di lingkungan terbatas
    }
  };

  const { canvasWorkspace, pinStockToCanvas, buildThesisBoardFromStock } = useUserCloudData();

  const isPinnedInCanvas = useMemo(() => {
    if (!canvasWorkspace || canvasWorkspace.boards.length === 0) return false;
    const active =
      canvasWorkspace.boards.find((b) => b.id === canvasWorkspace.activeBoardId) ??
      canvasWorkspace.boards[0];
    return active.nodes.some((n) => n.type === "stock" && n.ticker === stock.ticker);
  }, [canvasWorkspace, stock.ticker]);

  const [pinnedCanvasTicker, setPinnedCanvasTicker] = useState<string | null>(null);
  const [thesisBoardFullNotice, setThesisBoardFullNotice] = useState<boolean>(false);
  const showPinnedCanvasState = isPinnedInCanvas || pinnedCanvasTicker === stock.ticker;

  const handlePinStockToCanvas = useCallback(() => {
    const targetTicker = stock.ticker;
    pinStockToCanvas({
      ticker: targetTicker,
      name: stock.name,
      sector: stock.sector,
    });
    setPinnedCanvasTicker(targetTicker);
    setTimeout(() => {
      setPinnedCanvasTicker((cur) => (cur === targetTicker ? null : cur));
    }, 2000);
  }, [pinStockToCanvas, stock.name, stock.sector, stock.ticker]);

  const handleBuildThesisBoardForStock = useCallback(() => {
    const res = buildThesisBoardFromStock(
      {
        ticker: stock.ticker,
        name: stock.name,
        sector: stock.sector,
      },
      liveNewsItems,
      macroTickers
    );
    if (!res.created && res.isFull) {
      setThesisBoardFullNotice(true);
      setTimeout(() => setThesisBoardFullNotice(false), 3000);
      return;
    }
    if (res.created) {
      onOpenCanvas?.();
    }
  }, [
    buildThesisBoardFromStock,
    liveNewsItems,
    macroTickers,
    onOpenCanvas,
    stock.name,
    stock.sector,
    stock.ticker,
  ]);

  // Handle Money Inputs with Thousand Separator
  const handleDcaChange = (valStr: string) => {
    const num = parseFormattedNumber(valStr);
    setQuarterlyDCA(num);
    setDcaInputStr(formatNumber(num));
  };

  const handleLumpSumChange = (valStr: string) => {
    const num = parseFormattedNumber(valStr);
    setInitialCapital(num);
    setLumpSumInputStr(formatNumber(num));
  };

  // DCA Simulation Logic based on active source (Yahoo Finance weekly→quarterly or Illustrative 29-point quarterly)
  const yahooAvailableStartYears = useMemo(() => {
    if (!useYahooSimulator || simYahooData.stockPoints.length === 0) return [];
    const firstYear = parseInt(String(simYahooData.stockPoints[0].time).slice(0, 4), 10) || 2020;
    const candidates = [2015, 2018, 2020, 2021, 2022, 2023, 2024, 2025];
    return candidates.filter((y) => y >= firstYear).map(String);
  }, [useYahooSimulator, simYahooData.stockPoints]);

  const simYearOptions =
    useYahooSimulator && yahooAvailableStartYears.length > 0
      ? yahooAvailableStartYears
      : ["2020", "2021", "2022", "2023", "2024", "2025"];
  const effectiveSimStartYear = simYearOptions.includes(simStartYear)
    ? simStartYear
    : simYearOptions.includes("2020")
    ? "2020"
    : simYearOptions[0] || "2020";

  const simulationResults = useMemo(() => {
    if (useYahooSimulator) {
      if (simYahooData.ticker !== selectedTicker || simYahooData.error || simYahooData.stockPoints.length === 0) {
        return null;
      }
      const stockQ = aggregateHistoryToQuarterly(simYahooData.stockPoints);
      const ihsgQ = aggregateHistoryToQuarterly(simYahooData.ihsgPoints);
      return runQuarterlyDcaSimulation({
        stockSeries: stockQ,
        ihsgSeries: ihsgQ,
        startYear: parseInt(effectiveSimStartYear, 10) || 2020,
        quarterlyDCA,
        initialCapital,
        reinvestDividends,
      });
    }

    const stockQ = mapIllustrativeToDcaPoints(HISTORICAL_SERIES[selectedTicker] || []);
    const ihsgQ = mapIllustrativeToDcaPoints(IHSG_HISTORICAL);
    return runQuarterlyDcaSimulation({
      stockSeries: stockQ,
      ihsgSeries: ihsgQ,
      startYear: parseInt(effectiveSimStartYear, 10) || 2020,
      quarterlyDCA,
      initialCapital,
      reinvestDividends,
    });
  }, [
    useYahooSimulator,
    simYahooData,
    selectedTicker,
    quarterlyDCA,
    initialCapital,
    effectiveSimStartYear,
    reinvestDividends,
  ]);

  const activeOriginBanner = activeLiveOrigin
    ? {
        label: "Berita pasar asal:",
        title: activeLiveOrigin.title,
        meta: `${activeLiveOrigin.publisher}${activeLiveOrigin.publishedWib ? ` • ${activeLiveOrigin.publishedWib}` : ""}`,
        externalLink: activeLiveOrigin.link,
        onBack: onBackToLiveNews,
      }
    : null;

  // Tab Berita Terkait Emiten (menggunakan feed live bersama + fallback query per ticker)
  const stockCompanyName = useMemo(() => {
    const curated = STOCKS_DATA.find((s) => s.ticker === selectedTicker);
    return curated?.name || quote?.name || "";
  }, [selectedTicker, quote?.name]);

  const matchedGeneralLiveNews = useMemo(() => {
    if (provider !== "yahoo") return [];
    return filterNewsByTicker(liveNewsItems, selectedTicker, stockCompanyName);
  }, [provider, liveNewsItems, selectedTicker, stockCompanyName]);

  const [tickerNewsState, setTickerNewsState] = useState<{
    ticker: string;
    items: LiveMarketNewsItem[];
  }>({ ticker: "", items: [] });

  const needsTickerNewsFetch =
    provider === "yahoo" &&
    activeTab === "news" &&
    matchedGeneralLiveNews.length < 2 &&
    tickerNewsState.ticker !== selectedTicker;

  useEffect(() => {
    if (!needsTickerNewsFetch) return;
    let cancelled = false;
    getLiveMarketNews(selectedTicker)
      .then((res) => {
        if (!cancelled) {
          setTickerNewsState({ ticker: selectedTicker, items: res.items });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTickerNewsState({ ticker: selectedTicker, items: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [needsTickerNewsFetch, selectedTicker]);

  const handleRefreshTickerNews = useCallback(() => {
    setTickerNewsState({ ticker: "", items: [] });
  }, []);

  const combinedTickerLiveNews = useMemo(() => {
    if (provider !== "yahoo") return [];
    const extra = tickerNewsState.ticker === selectedTicker ? tickerNewsState.items : [];
    const merged = [...matchedGeneralLiveNews, ...extra];
    merged.sort((a, b) => (a.publishedAt > b.publishedAt ? -1 : 1));
    const deduped: LiveMarketNewsItem[] = [];
    const seen = new Set<string>();
    for (const item of merged) {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 42);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    return deduped;
  }, [provider, matchedGeneralLiveNews, tickerNewsState, selectedTicker]);

  const relatedNewsBadgeCount =
    provider === "yahoo" ? combinedTickerLiveNews.length : 0;

  const isMissingYahooTicker = Boolean(
    provider === "yahoo" &&
      !hasCuratedBands &&
      !isHistoryLoading &&
      (!quote || quote.isFallback || quote.price <= 0) &&
      activePrice <= 0 &&
      Boolean(historyError)
  );

  const effectiveHistoryError = isMissingYahooTicker
    ? `Kode "${selectedTicker}" tidak ditemukan di Bursa Efek Indonesia / Yahoo Finance.`
    : historyError;

  const healthPillars = useMemo(
    () =>
      evaluateStockHealthPillars({
        sector: stock.sector,
        price: activePrice,
        peRatio: activePe,
        pbvRatio: activePbv,
        historicalPeMean: effectiveBands?.historicalPeMean,
        peSd1Minus: effectiveBands?.peSd1Minus,
        peSd2Minus: effectiveBands?.peSd2Minus,
        peSd1Plus: effectiveBands?.peSd1Plus,
        peSd2Plus: effectiveBands?.peSd2Plus,
        roe: stock.roe,
        der: stock.der,
        dividendYield: activeDivYield,
        targetBuyPrice: activeEntryMeta?.targetBuyPrice,
      }),
    [stock.sector, stock.roe, stock.der, activePrice, activePe, activePbv, effectiveBands, activeDivYield, activeEntryMeta?.targetBuyPrice]
  );

  const valuationGauge = useMemo(() => {
    if (!effectiveBands || activePe <= 0) return null;
    return computeValuationGaugePosition({
      activePe,
      activePrice,
      historicalPeMean: effectiveBands.historicalPeMean,
      peSd1Minus: effectiveBands.peSd1Minus,
      peSd2Minus: effectiveBands.peSd2Minus,
      peSd1Plus: effectiveBands.peSd1Plus,
      peSd2Plus: effectiveBands.peSd2Plus,
    });
  }, [effectiveBands, activePe, activePrice]);

  const handlePillarAction = useCallback(
    (action: StockHealthPillar["targetAction"]) => {
      if (action === "target") {
        setTargetEditorState({
          ticker: selectedTicker,
          isOpen: true,
          priceStr: activeEntryMeta?.targetBuyPrice
            ? formatNumber(activeEntryMeta.targetBuyPrice)
            : "",
          noteStr: activeEntryMeta?.note || "",
        });
        return;
      }
      setActiveTab(action);
      tabsDeckRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
    [selectedTicker, activeEntryMeta, setActiveTab]
  );

  return (
    <div className="flex flex-col space-y-1.5 font-sans">
      {/* Origin News Banner (if navigated from curated scenario or live RSS news) */}
      {activeOriginBanner && (
        <div className="bg-[#0E1622] border border-[#1E7B85]/60 rounded-xl p-3 sm:p-3.5 space-y-2.5 text-xs text-slate-200 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5 overflow-hidden">
              <div className="flex items-center space-x-2 min-w-0">
                <span className="text-[#2DD4BF] font-semibold whitespace-nowrap shrink-0">
                  {activeOriginBanner.label}
                </span>
                <span className="truncate italic text-slate-300 block">
                  &ldquo;{activeOriginBanner.title}&rdquo;
                </span>
              </div>
              {(activeOriginBanner.meta || activeOriginBanner.externalLink) && (
                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                  {activeOriginBanner.meta && <span>{activeOriginBanner.meta}</span>}
                  {activeOriginBanner.externalLink && (
                    <a
                      href={activeOriginBanner.externalLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1 text-[#2DD4BF] hover:underline"
                    >
                      <span>Sumber asli</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center space-x-2 shrink-0 self-stretch sm:self-auto justify-end">
              {activeOriginBanner.onBack && (
                <button
                  type="button"
                  onClick={activeOriginBanner.onBack}
                  className="min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 bg-[#1E7B85] hover:bg-[#1E7B85]/80 text-white rounded-lg text-xs font-semibold transition inline-flex items-center justify-center space-x-1.5 shadow-sm"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Berita</span>
                </button>
              )}
              {onCloseOriginPanel && (
                <button
                  type="button"
                  onClick={onCloseOriginPanel}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 text-slate-400 hover:text-white rounded-lg transition border border-[#1E2736] sm:border-transparent"
                  title="Tutup panel berita asal"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Emiten lain di berita ini */}
          {otherSupportedTickers.length > 0 && onSelectTicker && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#1C2738] text-[11px]">
              <span className="text-slate-400">Emiten lain di berita ini:</span>
              <div className="flex flex-wrap items-center gap-1.5 font-mono tnum">
                {otherSupportedTickers.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onSelectTicker(t)}
                    className="min-h-[36px] px-2.5 py-1 rounded bg-[#172332] hover:bg-[#1E7B85] text-slate-200 hover:text-white border border-[#25354A] hover:border-[#1E7B85] transition inline-flex items-center"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1. TOP SECTION: ASSET CONTEXT RIBBON + 5-PILLAR HEALTH PODS + LIGHTWEIGHT CHART */}
      <TerminalSpotlightCard className="rounded-[4px] overflow-hidden">
        <div className="relative z-10">
          <TerminalAssetHeader
            selectedTicker={selectedTicker}
            stock={stock}
            quote={quote}
            provider={provider}
            marketStatus={marketStatus}
            activePrice={activePrice}
            activePbv={activePbv}
            isMissingYahooTicker={isMissingYahooTicker}
            healthPillars={healthPillars}
            onTriggerPillarAction={handlePillarAction}
            isInWatchlist={isInWatchlist}
            isWatchlistFull={isWatchlistFull}
            onToggleWatchlist={onToggleWatchlist}
            activeEntryMeta={activeEntryMeta}
            targetBuyEval={targetBuyEval}
            isTargetEditorOpen={isTargetEditorOpen}
            targetEditorPriceStr={targetEditorState.priceStr}
            targetEditorNoteStr={targetEditorState.noteStr}
            onToggleTargetEditor={handleToggleTargetEditor}
            onTargetPriceInput={handleTargetPriceInput}
            onTargetNoteInput={(val) =>
              setTargetEditorState((prev) => ({ ...prev, noteStr: val }))
            }
            onSaveTargetEditor={handleSaveTargetEditor}
            onDeleteTargetMeta={() => {
              onSaveWatchlistMeta?.(selectedTicker, null);
              setTargetEditorState((prev) => ({ ...prev, isOpen: false }));
            }}
            onCloseTargetEditor={() =>
              setTargetEditorState((prev) => ({ ...prev, isOpen: false }))
            }
            hasSaveWatchlistMeta={Boolean(onSaveWatchlistMeta)}
            onAskAiStock={onAskAiStock}
            copiedResearchTicker={copiedResearchTicker}
            onCopyResearch={() => void handleCopyResearch()}
            showPinnedCanvasState={showPinnedCanvasState}
            onPinStockToCanvas={handlePinStockToCanvas}
            onBuildThesisBoard={handleBuildThesisBoardForStock}
            thesisBoardFullNotice={thesisBoardFullNotice}
            isMarketStatsOpen={isMarketStatsOpen}
            onToggleMarketStats={() => setIsMarketStatsOpen((prev) => !prev)}
            isQuickRailOpen={isQuickRailOpen}
            onToggleQuickRail={onToggleQuickRail}
          />

        {/* Kanvas Grafik Lightweight Charts */}
        <LightweightPriceChart
          ticker={selectedTicker}
          points={historyPoints}
          timeframe={chartTf}
          onTimeframeChange={(tf) => updateChartPreferencesStorage({ timeframe: tf })}
          provider={provider}
          isFallback={isHistoryFallback}
          isLoading={isHistoryLoading}
          currentPrice={quote?.price ?? stock.currentPrice}
          quoteOpen={quote?.open}
          quoteDayHigh={quote?.dayHigh}
          quoteDayLow={quote?.dayLow}
          marketState={quote?.marketState ?? (marketStatus?.isOpen ? "OPEN" : "CLOSED")}
          changePercent={quote?.changePercent ?? stock.change1D}
          lastUpdated={quote?.lastUpdated || marketStatus?.formattedTime}
          fairValuePrice={targetMeanPrice}
          targetBuyPrice={activeEntryMeta?.targetBuyPrice}
          error={effectiveHistoryError}
          onRetry={handleRetry}
          onApplyTradeSetup={onApplySetupToRiskDesk}
          customWatchlist={customWatchlist}
        />
        </div>
      </TerminalSpotlightCard>

      {/* 2. BOTTOM SECTION: TABBED MULTI-PANEL (VALUATION, SIMULATOR, FUNDAMENTAL) */}
      <div id="terminal-tabs-deck" ref={tabsDeckRef} className="scroll-mt-16 flex-1 flex flex-col">
      <TerminalSpotlightCard className="rounded-[4px] overflow-hidden flex-1 flex flex-col">
        <div className="relative z-10 flex-1 flex flex-col">
        {/* Navigation Tabs Header ala Rax Trade dengan sliding layoutId indicator */}
        <div className="flex items-center overflow-x-auto terminal-scroll border-b border-[#1B2230] bg-[#0B0E15] px-2">
          {[
            {
              id: "valuation" as const,
              shortLabel: "Valuasi",
              fullLabel: "Valuasi & P/E",
              title: "Valuasi dan P/E Band",
              icon: <Layers className="w-3.5 h-3.5" />,
            },
            {
              id: "simulator" as const,
              shortLabel: "Simulasi",
              fullLabel: "Simulasi & Replay",
              title: "Simulasi DCA & Replay Strategi Paper Trading",
              icon: <Calculator className="w-3.5 h-3.5" />,
            },
            {
              id: "timemachine" as const,
              shortLabel: "3D Odds",
              fullLabel: "Time Machine 3D",
              title: "Time Machine 3D Probability Terrain (Monte Carlo)",
              icon: <Compass className="w-3.5 h-3.5" />,
              pillText: "3D",
            },
            {
              id: "fundamental" as const,
              shortLabel: "Quant",
              fullLabel: "Profil & Quant",
              title: "Profil Fundamental & Skor Kuantitatif",
              icon: <Info className="w-3.5 h-3.5" />,
              pillText: quantScorecard.compositeScore !== null ? quantScorecard.grade : undefined,
            },
            {
              id: "screener" as const,
              shortLabel: "Screener",
              fullLabel: "Screener BEI",
              title: "Screener Kuantitatif & Peta Kuadran IDX30 / LQ45",
              icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
              pillText: "IDX30",
            },
            {
              id: "news" as const,
              shortLabel: "Berita",
              fullLabel: "Berita",
              title: "Berita Terkait Emiten",
              icon: <Newspaper className="w-3.5 h-3.5" />,
              badge: relatedNewsBadgeCount,
            },
            {
              id: "compare" as const,
              shortLabel: "Bandingkan",
              fullLabel: "Bandingkan",
              title: "Bandingkan Saham Head-to-Head",
              icon: <GitCompareArrows className="w-3.5 h-3.5" />,
            },
            {
              id: "allocation" as const,
              shortLabel: "Alokasi",
              fullLabel: "Alokasi",
              title: "Simulasi Alokasi Modal & Lot Watchlist",
              icon: <PieChart className="w-3.5 h-3.5" />,
            },
          ].map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                title={tab.title}
                className={`relative flex items-center space-x-1.5 px-3 sm:px-3.5 py-2.5 text-xs font-sans font-medium transition-colors whitespace-nowrap ${
                  isSelected ? "text-white font-semibold" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.icon}
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.fullLabel}</span>
                {tab.badge && tab.badge > 0 ? (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#1E7B85]/25 text-[#2DD4BF] font-mono text-[10px] tnum">
                    {tab.badge}
                  </span>
                ) : null}
                {"pillText" in tab && tab.pillText ? (
                  <span className="px-1.5 py-0.2 rounded bg-[#22C55E]/15 border border-[#22C55E]/30 text-[#22C55E] font-mono text-[9.5px] font-bold">
                    {tab.pillText}
                  </span>
                ) : null}
                {isSelected && (
                  <motion.span
                    layoutId="terminal-main-tab-underline"
                    transition={SPRING_SNAP}
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2DD4BF]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: VALUASI & P/E BAND */}
        {activeTab === "valuation" && (
          <StockValuationTab
            ticker={stock.ticker}
            isLiveValuation={isLiveValuation}
            activePrice={activePrice}
            activeEps={activeEps}
            activeBvps={activeBvps}
            activePe={activePe}
            activePbv={activePbv}
            activeDivYield={activeDivYield}
            financialCurrency={quote?.financialCurrency}
            valuationGauge={valuationGauge}
            effectiveBands={effectiveBands}
            valuationDiagnosis={valuationDiagnosis}
            targetMeanPrice={targetMeanPrice}
            targetSd1PlusPrice={targetSd1PlusPrice}
            targetSd2PlusPrice={targetSd2PlusPrice}
            targetSd1MinusPrice={targetSd1MinusPrice}
            targetSd2MinusPrice={targetSd2MinusPrice}
            meanUpside={meanUpside}
            grahamNumber={grahamNumber}
            grahamUpside={grahamUpside}
          />
        )}

        {/* TAB 2: SIMULASI DCA & REPLAY STRATEGI */}
        {activeTab === "simulator" && (
          <div>
            <div className="px-4 md:px-5 pt-3.5 flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex bg-[#080A0F] p-0.5 rounded-lg border border-[#1E2736] text-xs"
                role="tablist"
                aria-label="Mode simulasi dan backtest"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={simulatorSubMode === "dca"}
                  onClick={() => setSimulatorSubMode("dca")}
                  className={`px-3 py-1.5 rounded-md transition ${
                    simulatorSubMode === "dca"
                      ? "bg-[#1E7B85] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  DCA &amp; Lump-Sum
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={simulatorSubMode === "replay"}
                  onClick={() => setSimulatorSubMode("replay")}
                  className={`px-3 py-1.5 rounded-md transition ${
                    simulatorSubMode === "replay"
                      ? "bg-[#1E7B85] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Replay Strategi (Backtest)
                </button>
              </div>
            </div>

            {simulatorSubMode === "dca" ? (
              <StockDcaSimulatorTab
                selectedTicker={selectedTicker}
                provider={provider}
                useYahooSimulator={useYahooSimulator}
                simSourcePref={simSourcePref}
                onChangeSimSourcePref={setSimSourcePref}
                dcaInputStr={dcaInputStr}
                quarterlyDCA={quarterlyDCA}
                onDcaChange={handleDcaChange}
                lumpSumInputStr={lumpSumInputStr}
                onLumpSumChange={handleLumpSumChange}
                effectiveSimStartYear={effectiveSimStartYear}
                simYearOptions={simYearOptions}
                onChangeSimStartYear={setSimStartYear}
                reinvestDividends={reinvestDividends}
                onToggleReinvestDividends={() => setReinvestDividends(!reinvestDividends)}
                isSimLoading={isSimLoading}
                simError={simYahooData.error}
                onSimRetry={handleSimRetry}
                simulationResults={simulationResults}
              />
            ) : (
              <StrategyReplayPanel
                ticker={selectedTicker}
                provider={provider}
                onApplySetupToRiskDesk={onApplySetupToRiskDesk}
              />
            )}
          </div>
        )}

        {/* TAB 3: TIME MACHINE 3D PROBABILITY TERRAIN */}
        {activeTab === "timemachine" && (
          <TimeMachine3DPane
            ticker={selectedTicker}
            sector={stock.sector}
            currentPrice={activePrice}
            fairValuePrice={targetMeanPrice > 0 ? targetMeanPrice : undefined}
            historyPoints={
              chartTf === "15m"
                ? dailyCalibration?.ticker === selectedTicker
                  ? dailyCalibration.points
                  : simYahooData.ticker === selectedTicker
                  ? simYahooData.stockPoints
                  : historyPoints
                : historyPoints
            }
            provider={provider}
            syncedSetup={syncedTradeSetup}
            onApplySetupToRiskDesk={onApplySetupToRiskDesk}
          />
        )}

        {/* TAB 4: PROFIL FUNDAMENTAL */}
        {activeTab === "fundamental" && (
          <StockFundamentalTab
            stock={stock}
            activePrice={activePrice}
            hasCuratedBands={hasCuratedBands}
            isLiveValuation={isLiveValuation}
            activePbv={activePbv}
            activeDivYield={activeDivYield}
            quantScorecard={quantScorecard}
            riskFreeRatePct={riskFreeRatePct}
            onChangeRiskFreeRatePct={setRiskFreeRatePct}
          />
        )}

        {/* TAB 4B: SCREENER KUANTITATIF IDX30 / LQ45 */}
        {activeTab === "screener" && (
          <IdxScreenerPane
            provider={provider}
            selectedTicker={selectedTicker}
            customWatchlist={customWatchlist}
            isWatchlistFull={isWatchlistFull}
            onSelectTicker={onSelectTicker}
            onToggleWatchlist={onToggleWatchlist}
            onOpenCanvas={onOpenCanvas}
          />
        )}

        {/* TAB 5: BERITA TERKAIT EMITEN */}
        {activeTab === "news" && (
          <StockNewsTab
            selectedTicker={selectedTicker}
            provider={provider}
            needsTickerNewsFetch={needsTickerNewsFetch}
            combinedTickerLiveNews={combinedTickerLiveNews}
            onRefreshTickerNews={handleRefreshTickerNews}
            onSelectTicker={onSelectTicker}
            onAskAiTerminalNews={onAskAiTerminalNews}
          />
        )}

        {/* TAB 5: BANDINGKAN (MULTI-SAHAM HEAD-TO-HEAD & KURVA PERFORMA %) */}
        {activeTab === "compare" && (
          <StockCompareTab
            primaryTicker={selectedTicker}
            primaryMetrics={primaryComparableMetrics}
            quotes={allQuotes}
            provider={provider}
            customWatchlist={customWatchlist}
            watchlistNotes={watchlistNotes}
            onSelectTicker={onSelectTicker}
            onAskAiCompare={onAskAiCompare}
          />
        )}

        {/* TAB 6: ALOKASI MODAL WATCHLIST (LOT BEI, DIVIDEN, SEKTOR) */}
        {activeTab === "allocation" && (
          <StockAllocationTab
            quotes={allQuotes}
            provider={provider}
            customWatchlist={customWatchlist}
            watchlistNotes={watchlistNotes}
            onSelectTicker={onSelectTicker}
            onAskAiAllocation={onAskAiAllocation}
          />
        )}
        </div>
      </TerminalSpotlightCard>
      </div>
    </div>
  );
};
