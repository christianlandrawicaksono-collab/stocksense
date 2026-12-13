"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { AiArticleContext, AiMarketContext } from "@/app/api/ai/analyze/route";
import type { AppMode } from "@/components/layout/Navbar";
import type { CustomStockAiMetrics } from "@/components/terminal/TerminalMainPane";
import { STOCKS_DATA } from "@/data/stocksData";
import {
  buildAlertCenterSummary,
  getBrowserAlertsPrefServerSnapshot,
  readBrowserAlertsPrefSnapshot,
  subscribeBrowserAlertsPref,
  triggerSafeBrowserNotification,
  writeBrowserAlertsPref,
} from "@/lib/alert-center";
import { createEpistemicMeta } from "@/lib/epistemic";
import { formatRupiah } from "@/lib/format";
import type { PendingOrderExecutionToast } from "@/hooks/usePaperPendingOrderWatcher";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { PaperPendingOrder } from "@/lib/paper-orders";
import { evaluatePriceAlerts, type PriceAlertRule } from "@/lib/price-alerts";
import { summarizeWatchlistBuySignals, type WatchlistEntryMeta } from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export function buildLiveNewsArticleContext(item: LiveMarketNewsItem): AiArticleContext {
  return {
    title: item.title,
    category: item.category,
    catalyst: `Sumber berita: ${item.publisher} (${item.publishedWib})`,
    summary: item.summary,
    overallImpact:
      item.tickers.length > 0
        ? `Emiten disebut: ${item.tickers.join(", ")}`
        : "Berita pasar modal terkini.",
    isLive: true,
    publisher: item.publisher,
    publishedWib: item.publishedWib,
    link: item.link,
    tickers: item.tickers,
    epistemic: createEpistemicMeta({
      tier: "media_claim",
      asOf: item.publishedAt || undefined,
      sourceLabel: item.publisher || "Feed RSS Pasar Modal",
    }),
  };
}

const emptySubscribe = () => () => {};

function subscribeMediaQuery(query: string, listener: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(query);
  mql.addEventListener("change", listener);
  return () => mql.removeEventListener("change", listener);
}

const subscribeMobileViewport = (listener: () => void) =>
  subscribeMediaQuery("(max-width: 767px)", listener);
const getMobileViewportSnapshot = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 767px)").matches
    : false;
const getFalseServerSnapshot = () => false;

const subscribeXlViewport = (listener: () => void) =>
  subscribeMediaQuery("(min-width: 1280px)", listener);
const getXlViewportSnapshot = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(min-width: 1280px)").matches
    : true;
const getTrueServerSnapshot = () => true;

export function useWorkspaceViewportFlags() {
  const isMobileViewport = useSyncExternalStore(
    subscribeMobileViewport,
    getMobileViewportSnapshot,
    getFalseServerSnapshot
  );
  const isXlDesktop = useSyncExternalStore(
    subscribeXlViewport,
    getXlViewportSnapshot,
    getTrueServerSnapshot
  );
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  return { isMobileViewport, isXlDesktop, isHydrated };
}

interface UseTerminalAlertsAndContextArgs {
  currentMode: AppMode;
  provider: MarketProvider;
  selectedTicker: string;
  quotes: Record<string, MarketQuote>;
  macroTickers: MarketTickerItem[];
  customWatchlist: string[];
  watchlistNotes: Record<string, WatchlistEntryMeta>;
  paperPendingOrders: PaperPendingOrder[];
  priceAlerts: PriceAlertRule[];
  liveNewsItems: LiveMarketNewsItem[];
  pendingOrderToast: PendingOrderExecutionToast | null;
  customAiMetrics: CustomStockAiMetrics | null;
  allocationAiSummary: string | null;
  activeLiveNewsForAi: LiveMarketNewsItem | null;
  originLiveNews: LiveMarketNewsItem | null;
}

export function useTerminalAlertsAndContext({
  currentMode,
  provider,
  selectedTicker,
  quotes,
  macroTickers,
  customWatchlist,
  watchlistNotes,
  paperPendingOrders,
  priceAlerts,
  liveNewsItems,
  pendingOrderToast,
  customAiMetrics,
  allocationAiSummary,
  activeLiveNewsForAi,
  originLiveNews,
}: UseTerminalAlertsAndContextArgs) {
  const watchlistBuySummary = useMemo(() => {
    const curatedPrices = new Map(STOCKS_DATA.map((s) => [s.ticker, s.currentPrice]));
    const priceByTicker: Record<string, number> = {};
    for (const ticker of customWatchlist) {
      const q = quotes[ticker];
      if (q && q.price > 0) {
        priceByTicker[ticker] = q.price;
      } else if (provider !== "yahoo") {
        const curatedPrice = curatedPrices.get(ticker);
        if (curatedPrice && curatedPrice > 0) {
          priceByTicker[ticker] = curatedPrice;
        }
      }
    }
    return summarizeWatchlistBuySignals(customWatchlist, watchlistNotes, priceByTicker);
  }, [customWatchlist, watchlistNotes, quotes, provider]);

  const evaluatedPriceAlerts = useMemo(
    () => evaluatePriceAlerts(priceAlerts, quotes, provider),
    [priceAlerts, quotes, provider]
  );

  const alertSummary = useMemo(
    () =>
      buildAlertCenterSummary({
        watchlistBuySummary,
        pendingOrders: paperPendingOrders,
        liveNewsItems,
        customWatchlist,
        triggeredPriceAlerts: evaluatedPriceAlerts.triggered,
      }),
    [
      watchlistBuySummary,
      paperPendingOrders,
      liveNewsItems,
      customWatchlist,
      evaluatedPriceAlerts.triggered,
    ]
  );

  const browserAlertsFlag = useSyncExternalStore(
    subscribeBrowserAlertsPref,
    readBrowserAlertsPrefSnapshot,
    getBrowserAlertsPrefServerSnapshot
  );
  const browserAlertsEnabled = browserAlertsFlag === "1";

  const handleToggleBrowserAlerts = useCallback(() => {
    if (browserAlertsEnabled) {
      writeBrowserAlertsPref(false);
      return;
    }
    if (typeof window !== "undefined" && typeof Notification !== "undefined") {
      if (Notification.permission === "default") {
        void Notification.requestPermission().then((perm) => {
          writeBrowserAlertsPref(perm === "granted");
        });
        return;
      }
      writeBrowserAlertsPref(Notification.permission === "granted");
      return;
    }
    writeBrowserAlertsPref(true);
  }, [browserAlertsEnabled]);

  const notifiedAlertKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!browserAlertsEnabled) return;
    for (const hit of watchlistBuySummary.hitItems) {
      const key = `buy-hit:${hit.ticker}:${hit.targetBuyPrice}`;
      if (!notifiedAlertKeysRef.current.has(key)) {
        notifiedAlertKeysRef.current.add(key);
        triggerSafeBrowserNotification(
          `${hit.ticker} Masuk Area Beli`,
          `Harga ${formatRupiah(hit.price)} menyentuh target beli ${formatRupiah(hit.targetBuyPrice)}.`
        );
      }
    }
  }, [browserAlertsEnabled, watchlistBuySummary.hitItems]);

  useEffect(() => {
    if (!browserAlertsEnabled || !pendingOrderToast || pendingOrderToast.kind !== "ok") return;
    const key = `order-toast:${pendingOrderToast.text}`;
    if (!notifiedAlertKeysRef.current.has(key)) {
      notifiedAlertKeysRef.current.add(key);
      triggerSafeBrowserNotification("Order Paper Trading Tereksekusi", pendingOrderToast.text);
    }
  }, [browserAlertsEnabled, pendingOrderToast]);

  useEffect(() => {
    if (!browserAlertsEnabled) return;
    for (const item of evaluatedPriceAlerts.triggered) {
      const key = `custom-alert:${item.rule.id}:${item.rule.condition}:${item.rule.threshold}`;
      if (!notifiedAlertKeysRef.current.has(key)) {
        notifiedAlertKeysRef.current.add(key);
        triggerSafeBrowserNotification(
          `Alert ${item.rule.ticker}: ${item.thresholdSummary}`,
          `Kondisi tercapai (${item.metricSummary}).`
        );
      }
    }
  }, [browserAlertsEnabled, evaluatedPriceAlerts.triggered]);

  const ihsgChangePercent = useMemo(() => {
    const match = macroTickers.find((m) => m.symbol.trim().toUpperCase() === "IHSG");
    return match && typeof match.change === "number" && Number.isFinite(match.change)
      ? match.change
      : undefined;
  }, [macroTickers]);

  const quickRailStockMeta = useMemo(() => {
    const curated = STOCKS_DATA.find((s) => s.ticker === selectedTicker);
    const q = quotes[selectedTicker];
    const isLive = Boolean(provider === "yahoo" && q && !q.isFallback);
    const price = q && q.price > 0 ? q.price : provider !== "yahoo" ? curated?.currentPrice ?? 0 : 0;
    const changePercent = q?.changePercent ?? curated?.change1D ?? 0;
    const dividendYield =
      isLive && q?.dividendYield !== undefined && q.dividendYield >= 0
        ? q.dividendYield
        : curated?.dividendYield ?? 0;
    const companyName = q?.name || curated?.name || selectedTicker;
    const activeEps =
      isLive && q?.eps && q.eps > 0
        ? q.eps
        : curated
        ? curated.currentPrice / curated.peRatio
        : 0;
    const targetMeanPrice =
      curated && activeEps > 0
        ? Math.round(activeEps * curated.historicalPeMean)
        : customAiMetrics?.ticker === selectedTicker
        ? customAiMetrics.targetMeanPrice
        : undefined;
    return { price, changePercent, dividendYield, companyName, targetMeanPrice };
  }, [selectedTicker, quotes, provider, customAiMetrics]);

  const activeAiContext: AiMarketContext = useMemo(() => {
    const curatedMeta = STOCKS_DATA.find((s) => s.ticker === selectedTicker) || null;
    const customMetrics =
      !curatedMeta && customAiMetrics?.ticker === selectedTicker ? customAiMetrics : null;
    const activeQuote = quotes[selectedTicker];
    const isLive = Boolean(provider === "yahoo" && activeQuote && !activeQuote.isFallback);
    const activePrice = activeQuote?.price ?? curatedMeta?.currentPrice ?? 0;

    const activeEps =
      isLive && activeQuote?.eps && activeQuote.eps > 0
        ? activeQuote.eps
        : curatedMeta
        ? curatedMeta.currentPrice / curatedMeta.peRatio
        : 0;
    const targetMeanPrice =
      curatedMeta && activeEps > 0
        ? Math.round(activeEps * curatedMeta.historicalPeMean)
        : customMetrics?.targetMeanPrice;
    const historicalPeMean =
      curatedMeta?.historicalPeMean ?? customMetrics?.historicalPeMean ?? 0;
    const activePe =
      isLive && activeQuote?.peRatio && activeQuote.peRatio > 0
        ? activeQuote.peRatio
        : curatedMeta?.peRatio ?? 0;
    const activePbv =
      isLive && activeQuote?.pbvRatio && activeQuote.pbvRatio > 0
        ? activeQuote.pbvRatio
        : curatedMeta?.pbvRatio ?? 0;
    const activeDiv =
      isLive && activeQuote?.dividendYield !== undefined && activeQuote.dividendYield >= 0
        ? activeQuote.dividendYield
        : curatedMeta?.dividendYield ?? 0;

    const curatedByTicker = new Map(STOCKS_DATA.map((s) => [s.ticker, s]));
    const customSet = new Set(customWatchlist);
    const peerTickers = Array.from(
      new Set([...customWatchlist, ...STOCKS_DATA.map((s) => s.ticker)])
    );

    const watchlistPeers = peerTickers
      .map((ticker) => {
        const s = curatedByTicker.get(ticker);
        const q = quotes[ticker];
        const peerLive = Boolean(provider === "yahoo" && q && !q.isFallback);
        const price = q?.price ?? s?.currentPrice ?? 0;
        if (price <= 0) return null;
        return {
          ticker,
          sector:
            s?.sector ||
            q?.sector ||
            (customAiMetrics?.ticker === ticker && customAiMetrics.sector) ||
            "Saham BEI",
          price,
          changePercent: q?.changePercent ?? s?.change1D ?? 0,
          peRatio: peerLive && q?.peRatio && q.peRatio > 0 ? q.peRatio : s?.peRatio ?? 0,
          pbvRatio: peerLive && q?.pbvRatio && q.pbvRatio > 0 ? q.pbvRatio : s?.pbvRatio ?? 0,
          dividendYield:
            peerLive && q?.dividendYield !== undefined && q.dividendYield >= 0
              ? q.dividendYield
              : s?.dividendYield ?? 0,
          isLive: peerLive,
          isInCustomWatchlist: customSet.has(ticker),
          targetBuyPrice: watchlistNotes[ticker]?.targetBuyPrice,
          watchlistNote: watchlistNotes[ticker]?.note,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const articleContext =
      currentMode === "berita" && activeLiveNewsForAi
        ? buildLiveNewsArticleContext(activeLiveNewsForAi)
        : currentMode === "terminal" && originLiveNews
        ? buildLiveNewsArticleContext(originLiveNews)
        : undefined;

    const activeEntryMeta = watchlistNotes[selectedTicker];

    return {
      mode: currentMode === "terminal" ? "terminal" : "berita",
      provider,
      customWatchlist,
      stock:
        currentMode === "terminal" && activePrice > 0
          ? {
              ticker: curatedMeta?.ticker || selectedTicker,
              name: curatedMeta?.name || activeQuote?.name || selectedTicker,
              sector:
                curatedMeta?.sector ||
                activeQuote?.sector ||
                customMetrics?.sector ||
                "Bursa Efek Indonesia",
              price: activePrice,
              changePercent: activeQuote?.changePercent ?? curatedMeta?.change1D ?? 0,
              peRatio: activePe,
              historicalPeMean,
              targetMeanPrice,
              pbvRatio: activePbv,
              dividendYield: activeDiv,
              roe: curatedMeta?.roe ?? activeQuote?.roe ?? customMetrics?.roe,
              der: curatedMeta?.der ?? activeQuote?.der ?? customMetrics?.der,
              isLive,
              isCurated: Boolean(curatedMeta),
              isInWatchlist: customSet.has(selectedTicker),
              targetBuyPrice: activeEntryMeta?.targetBuyPrice,
              watchlistNote: activeEntryMeta?.note,
              strengths: curatedMeta?.strengths ?? [],
              risks: curatedMeta?.risks ?? [],
              epistemic:
                activeQuote?.epistemic ??
                createEpistemicMeta({
                  tier: isLive ? "verified_live" : "model_estimate",
                  sourceLabel: isLive ? "Yahoo Finance" : "Acuan Riset StocksSense",
                }),
            }
          : undefined,
      watchlistPeers,
      ...(allocationAiSummary ? { allocationSummary: allocationAiSummary } : {}),
      article: articleContext,
      macroTickers: macroTickers.map((t) => ({
        symbol: t.symbol,
        value: t.value,
        change: t.change,
      })),
      epistemic: createEpistemicMeta({
        tier: provider === "yahoo" ? "verified_live" : "model_estimate",
        sourceLabel: provider === "yahoo" ? "Yahoo Finance + RSS Live" : "Acuan Riset StocksSense",
      }),
    };
  }, [
    currentMode,
    provider,
    selectedTicker,
    quotes,
    customWatchlist,
    watchlistNotes,
    allocationAiSummary,
    customAiMetrics,
    originLiveNews,
    macroTickers,
    activeLiveNewsForAi,
  ]);

  return {
    watchlistBuySummary,
    evaluatedPriceAlerts,
    alertSummary,
    browserAlertsEnabled,
    handleToggleBrowserAlerts,
    ihsgChangePercent,
    quickRailStockMeta,
    activeAiContext,
  };
}
