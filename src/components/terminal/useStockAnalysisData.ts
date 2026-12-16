"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { STOCKS_DATA, HISTORICAL_SERIES, IHSG_HISTORICAL } from "@/data/stocksData";
import type { ComparableStockMetrics } from "@/lib/compare";
import {
  getChartPrefsServerSnapshot,
  parseChartPreferencesJson,
  readChartPrefsStorageSnapshot,
  resolveEffectiveTimeframe,
  subscribeChartPrefsStorage,
} from "@/lib/chart-prefs";
import {
  aggregateHistoryToQuarterly,
  mapIllustrativeToDcaPoints,
  runQuarterlyDcaSimulation,
} from "@/lib/dca-simulator";
import { formatMultiple, formatNumber, formatPersen, formatRupiah, parseFormattedNumber } from "@/lib/format";
import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  getLiveMarketNews,
  getStockProfile,
  type MarketHistoryPoint,
  type MarketProvider,
  type MarketQuote,
  type StockProfileData,
} from "@/lib/market-data";
import type { MarketStatus } from "@/lib/market-hours";
import { filterNewsByTicker } from "@/lib/news-brief";
import { evaluateQuantScorecard } from "@/lib/quant-scoring";
import { computeValuationGaugePosition, evaluateStockHealthPillars } from "@/lib/stock-health";
import { computeHistoricalPeBands } from "@/lib/valuation-bands";
import type { LiveMarketNewsItem } from "@/types/market";
import type { CustomStockAiMetrics, TerminalTab } from "./TerminalMainPane";

interface UseStockAnalysisDataArgs {
  selectedTicker: string;
  provider: MarketProvider;
  quote?: MarketQuote;
  marketStatus?: MarketStatus;
  activeTab: TerminalTab;
  originLiveNews: LiveMarketNewsItem | null;
  liveNewsItems: LiveMarketNewsItem[];
  targetBuyPrice?: number;
  riskFreeRatePct: number;
  onCustomAiMetrics?: (metrics: CustomStockAiMetrics | null) => void;
  onActiveHistoryChange?: (ticker: string, points: MarketHistoryPoint[]) => void;
}

export function useStockAnalysisData({
  selectedTicker,
  provider,
  quote,
  marketStatus,
  activeTab,
  originLiveNews,
  liveNewsItems,
  targetBuyPrice,
  riskFreeRatePct,
  onCustomAiMetrics,
  onActiveHistoryChange,
}: UseStockAnalysisDataArgs) {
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

  const otherSupportedTickers = useMemo(() => {
    const supported = new Set(["ADRO", "ANTM", "ASII", "BBCA", "BBRI", "BMRI", "ICBP", "MEDC", "TLKM"]);
    const rawTickers = originLiveNews ? originLiveNews.tickers : [];
    const tickers = rawTickers.filter((t) => {
      if (t === selectedTicker) return false;
      return provider === "yahoo" ? /^[A-Z]{4}$/.test(t) : supported.has(t);
    });
    return Array.from(new Set(tickers));
  }, [originLiveNews, selectedTicker, provider]);

  // DCA Simulator inputs (Quarterly frequency)
  const [quarterlyDCA, setQuarterlyDCA] = useState<number>(3000000);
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
        operatingCashFlow:
          provider === "yahoo" ? liveProfileForTicker?.operatingCashFlow : undefined,
        freeCashFlow: provider === "yahoo" ? liveProfileForTicker?.freeCashFlow : undefined,
        netCash: provider === "yahoo" ? liveProfileForTicker?.netCash : undefined,
        currentRatio: provider === "yahoo" ? liveProfileForTicker?.currentRatio : undefined,
        evToEbitda: provider === "yahoo" ? liveProfileForTicker?.evToEbitda : undefined,
        grossMarginPct: provider === "yahoo" ? liveProfileForTicker?.grossMarginPct : undefined,
        operatingMarginPct:
          provider === "yahoo" ? liveProfileForTicker?.operatingMarginPct : undefined,
        returnOnAssetsPct:
          provider === "yahoo" ? liveProfileForTicker?.returnOnAssetsPct : undefined,
        fcfYieldPct: provider === "yahoo" ? liveProfileForTicker?.fcfYieldPct : undefined,
        accrualRatio: provider === "yahoo" ? liveProfileForTicker?.accrualRatio : undefined,
        piotroski: provider === "yahoo" ? liveProfileForTicker?.piotroski : undefined,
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
      operatingCashFlow: customProfile?.operatingCashFlow,
      freeCashFlow: customProfile?.freeCashFlow,
      netCash: customProfile?.netCash,
      currentRatio: customProfile?.currentRatio,
      evToEbitda: customProfile?.evToEbitda,
      grossMarginPct: customProfile?.grossMarginPct,
      operatingMarginPct: customProfile?.operatingMarginPct,
      returnOnAssetsPct: customProfile?.returnOnAssetsPct,
      fcfYieldPct: customProfile?.fcfYieldPct,
      accrualRatio: customProfile?.accrualRatio,
      piotroski: customProfile?.piotroski,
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
      targetBuyPrice,
      isLive: isLiveValuation,
    }),
    [
      stock,
      activePrice,
      quote,
      activePe,
      activePbv,
      activeDivYield,
      targetBuyPrice,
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
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada di bawah batas -2 SD (${formatMultiple(sd2Minus, 1)}), ${formatPersen(absDiff, 1)} di bawah ${bandLabel} (${formatMultiple(mean, 1)}). Area deviasi terendah secara komparatif.`,
      };
    } else if (pe <= sd1Minus) {
      return {
        label: "Undervalued (antara -2 SD dan -1 SD)",
        color: "text-[#34D399] bg-[#064E3B] border-[#059669] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada pada rentang deviasi rendah (${formatMultiple(sd2Minus, 1)} – ${formatMultiple(sd1Minus, 1)}), ${formatPersen(absDiff, 1)} di bawah ${bandLabel} (${formatMultiple(mean, 1)}).`,
      };
    } else if (pe <= mean) {
      return {
        label: "Valuasi wajar (antara -1 SD dan rerata)",
        color: "text-[#2DD4BF] bg-[#115E59]/50 border-[#14B8A6] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada mendekati ${bandLabel} (${formatMultiple(mean, 1)}), ${formatPersen(absDiff, 1)} di bawah titik tengah.`,
      };
    } else if (pe <= sd1Plus) {
      return {
        label: "Cukup premium (antara rerata dan +1 SD)",
        color: "text-[#FDE047] bg-[#78350F] border-[#D97706] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) berada ${formatPersen(absDiff, 1)} di atas ${bandLabel} (${formatMultiple(mean, 1)}), berada di bawah batas atas +1 SD (${formatMultiple(sd1Plus, 1)}).`,
      };
    } else {
      return {
        label: "Overvalued (di atas +1 SD)",
        color: "text-[#F87171] bg-[#7F1D1D] border-[#DC2626] font-medium",
        verdict: `Rasio P/E pada ${priceSourceLabel} (${formatMultiple(pe, 1)} pada ${formatRupiah(activePrice)}) melampaui batas deviasi atas +1 SD (${formatMultiple(sd1Plus, 1)}), ${formatPersen(absDiff, 1)} di atas ${bandLabel} (${formatMultiple(mean, 1)}).`,
      };
    }
  }, [effectiveBands, stock.ticker, activePe, activePbv, activePrice, isLiveValuation]);

  const handleDcaChange = useCallback((valStr: string) => {
    const num = parseFormattedNumber(valStr);
    setQuarterlyDCA(num);
    setDcaInputStr(formatNumber(num));
  }, []);

  const handleLumpSumChange = useCallback((valStr: string) => {
    const num = parseFormattedNumber(valStr);
    setInitialCapital(num);
    setLumpSumInputStr(formatNumber(num));
  }, []);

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
      if (
        simYahooData.ticker !== selectedTicker ||
        simYahooData.error ||
        simYahooData.stockPoints.length === 0
      ) {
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
        targetBuyPrice,
      }),
    [
      stock.sector,
      stock.roe,
      stock.der,
      activePrice,
      activePe,
      activePbv,
      effectiveBands,
      activeDivYield,
      targetBuyPrice,
    ]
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

  return {
    chartTf,
    historyPoints,
    isHistoryLoading,
    isHistoryFallback,
    effectiveHistoryError,
    handleRetry,
    dailyCalibration,
    otherSupportedTickers,
    stock,
    hasCuratedBands,
    isLiveValuation,
    isMissingYahooTicker,
    activePrice,
    activeEps,
    activeBvps,
    activePe,
    activePbv,
    activeDivYield,
    effectiveBands,
    targetMeanPrice,
    targetSd1MinusPrice,
    targetSd2MinusPrice,
    targetSd1PlusPrice,
    targetSd2PlusPrice,
    grahamNumber,
    grahamUpside,
    meanUpside,
    quantScorecard,
    primaryComparableMetrics,
    valuationDiagnosis,
    healthPillars,
    valuationGauge,
    quarterlyDCA,
    dcaInputStr,
    lumpSumInputStr,
    handleDcaChange,
    handleLumpSumChange,
    simStartYear,
    setSimStartYear,
    simYearOptions,
    effectiveSimStartYear,
    reinvestDividends,
    setReinvestDividends,
    simSourcePref,
    setSimSourcePref,
    useYahooSimulator,
    isSimLoading,
    simYahooData,
    handleSimRetry,
    simulationResults,
    needsTickerNewsFetch,
    combinedTickerLiveNews,
    handleRefreshTickerNews,
    relatedNewsBadgeCount,
  };
}
