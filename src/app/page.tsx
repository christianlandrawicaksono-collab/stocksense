"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  Suspense,
} from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Navbar, AppMode } from "@/components/layout/Navbar";
import { MarketTicker } from "@/components/layout/MarketTicker";
import type { CustomStockAiMetrics, TerminalTab } from "@/components/terminal/TerminalMainPane";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import type { TerminalWorkspacePreset } from "@/components/terminal/TerminalTopBar";
import {
  EASE_TERMINAL,
  TerminalAmbientBackdrop,
  TerminalCursorField,
} from "@/components/terminal/terminalMotion";
import type { MarketHistoryPoint } from "@/lib/market-data";
import type { NewsChapterJumpRequest } from "@/components/news/NewsWorldScrollytelling";
import { GuestSyncBanner } from "@/components/auth/GuestSyncBanner";
import { PostLoginTransitionOverlay } from "@/components/auth/PostLoginTransitionOverlay";
import { SmartTransitionCurtain } from "@/components/layout/SmartTransitionCurtain";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import {
  beginModeChunkLoading,
  completeModeChunkLoading,
  type LoadingGateTarget,
} from "@/lib/loading-gate";
import {
  buildAlertCenterSummary,
  getBrowserAlertsPrefServerSnapshot,
  readBrowserAlertsPrefSnapshot,
  subscribeBrowserAlertsPref,
  triggerSafeBrowserNotification,
  writeBrowserAlertsPref,
} from "@/lib/alert-center";
import { evaluatePriceAlerts } from "@/lib/price-alerts";

function ChunkLoadingBeacon({
  mode,
  children,
}: {
  mode: LoadingGateTarget;
  children: React.ReactNode;
}) {
  useEffect(() => {
    beginModeChunkLoading(mode);
  }, [mode]);
  return <>{children}</>;
}

function withChunkReadySignal<P extends object>(
  mode: LoadingGateTarget,
  loader: () => Promise<React.ComponentType<P>>,
  fallback: () => React.ReactNode
) {
  return dynamic(
    async () => {
      const Comp = await loader();
      function MonitoredChunkComponent(props: P) {
        useEffect(() => {
          completeModeChunkLoading(mode);
        }, []);
        return <Comp {...props} />;
      }
      MonitoredChunkComponent.displayName = `ChunkReady(${mode})`;
      return MonitoredChunkComponent;
    },
    {
      ssr: false,
      loading: () => <ChunkLoadingBeacon mode={mode}>{fallback()}</ChunkLoadingBeacon>,
    }
  );
}

// Dynamic Code Splitting: pisahkan bundle Mode Terminal, Mode Berita, dan AI Drawer
// agar pengunjung awal hanya mengunduh JavaScript untuk mode yang sedang dibuka.
const TerminalTopBar = dynamic(
  () => import("@/components/terminal/TerminalTopBar").then((m) => m.TerminalTopBar),
  { ssr: false }
);
const TerminalWatchlist = dynamic(
  () => import("@/components/terminal/TerminalWatchlist").then((m) => m.TerminalWatchlist),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full rounded-[4px] bg-[#0D1118] border border-[#1B2230] animate-pulse" />
    ),
  }
);
const TerminalMainPane = withChunkReadySignal(
  "terminal",
  () => import("@/components/terminal/TerminalMainPane").then((m) => m.TerminalMainPane),
  () => (
    <div className="w-full min-h-[520px] rounded-[4px] bg-[#0D1118] border border-[#1B2230] flex items-center justify-center text-xs font-mono text-slate-400">
      Memuat Workstation Riset BEI...
    </div>
  )
);
const QuickResearchRail = dynamic(
  () => import("@/components/terminal/QuickResearchRail").then((m) => m.QuickResearchRail),
  { ssr: false }
);
const LeftIntelligenceDock = dynamic(
  () => import("@/components/terminal/LeftIntelligenceDock").then((m) => m.LeftIntelligenceDock),
  { ssr: false }
);
const RightTradingDeskDock = dynamic(
  () => import("@/components/terminal/RightTradingDeskDock").then((m) => m.RightTradingDeskDock),
  { ssr: false }
);
const UnifiedGlobalCommandDeck = dynamic(
  () =>
    import("@/components/terminal/UnifiedGlobalCommandDeck").then(
      (m) => m.UnifiedGlobalCommandDeck
    ),
  {
    ssr: false,
    loading: () => (
      <div className="w-full min-h-[380px] rounded-xl bg-[#0F131C]/85 border border-white/[0.06] flex items-center justify-center text-xs font-mono text-slate-400">
        Memuat Radar Global 3D...
      </div>
    ),
  }
);
const TerminalBottomDock = dynamic(
  () => import("@/components/terminal/TerminalBottomDock").then((m) => m.TerminalBottomDock),
  { ssr: false }
);
const TerminalCommandSearch = dynamic(
  () => import("@/components/terminal/TerminalCommandSearch").then((m) => m.TerminalCommandSearch),
  { ssr: false }
);

const EditorialCursorField = dynamic(
  () => import("@/components/news/EditorialCursorField").then((m) => m.EditorialCursorField),
  { ssr: false }
);
const NewsWorldScrollytelling = withChunkReadySignal(
  "berita",
  () =>
    import("@/components/news/NewsWorldScrollytelling").then((m) => m.NewsWorldScrollytelling),
  () => (
    <div className="w-full min-h-[72vh] flex items-center justify-center bg-[#FBFBFA] text-[#5A6068] text-xs font-mono">
      Menyiapkan 3D Global Market Pulse...
    </div>
  )
);
const EditorialPaperCurtain = dynamic(
  () => import("@/components/news/NewsWorldScrollytelling").then((m) => m.EditorialPaperCurtain),
  { ssr: false }
);
const NewsView = dynamic(
  () => import("@/components/news/NewsView").then((m) => m.NewsView),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-7xl mx-auto px-4 py-12 text-center text-xs font-mono text-[#5A6068]">
        Memuat Broadsheet Berita BEI...
      </div>
    ),
  }
);
const GeminiAiModal = dynamic(
  () => import("@/components/ai/GeminiAiModal").then((m) => m.GeminiAiModal),
  { ssr: false }
);
const ResearchCanvasWorkspace = withChunkReadySignal(
  "canvas",
  () =>
    import("@/components/canvas/ResearchCanvasWorkspace").then(
      (m) => m.ResearchCanvasWorkspace
    ),
  () => (
    <div className="w-full h-[calc(100vh-56px)] min-h-[600px] flex items-center justify-center bg-[#F2EFE7] text-[#5C564C] text-xs font-mono">
      Menyiapkan Canvas Investigasi...
    </div>
  )
);
import { ArrowUp, Search, X } from "lucide-react";
import { useMarketData } from "@/hooks/useMarketData";
import { useCorridors } from "@/hooks/useCorridors";
import { useGlobalMarkets } from "@/hooks/useGlobalMarkets";
import { useGlobalNews } from "@/hooks/useGlobalNews";
import { useLiveNews } from "@/hooks/useLiveNews";
import { useAiChat } from "@/hooks/useAiChat";
import { usePaperPendingOrderWatcher } from "@/hooks/usePaperPendingOrderWatcher";
import {
  GlobalMarketHubSnapshot,
  formatGlobalCurrency,
  formatGlobalIndexValue,
} from "@/lib/global-markets";
import {
  mapMacroSymbolToNewsChapter,
  type GlobalNewsChapterData,
  type GlobalNewsItem,
} from "@/lib/global-news";
import { formatPersen, formatRupiah } from "@/lib/format";
import { STOCKS_DATA } from "@/data/stocksData";
import {
  MAX_CUSTOM_WATCHLIST,
  summarizeWatchlistBuySignals,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import { createEpistemicMeta } from "@/lib/epistemic";
import { buildWorkspacePath, resolveWorkspaceDeepLink } from "@/lib/auth-ui";
import type { AiArticleContext, AiMarketContext } from "@/app/api/ai/analyze/route";
import type { LiveMarketNewsItem } from "@/types/market";

function buildLiveNewsArticleContext(item: LiveMarketNewsItem): AiArticleContext {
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

const MOBILE_DESK_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 34,
  mass: 0.8,
};

const MOBILE_DESK_DRAWER_VARIANTS = {
  hidden: { x: "100%", opacity: 0.92 },
  visible: { x: 0, opacity: 1 },
  exit: { x: "100%", opacity: 0.92 },
};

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

function HomeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Read state directly from URL query parameters (single source of truth for SSR and Client)
  const {
    mode: currentMode,
    ticker: selectedTicker,
    boardId: requestedBoardId,
    preferBeiOverviewTab,
  } = useMemo(() => resolveWorkspaceDeepLink(searchParams), [searchParams]);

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

  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [globalDeckPref, setGlobalDeckPref] = useState<boolean | null>(null);
  const isGlobalDeckOpen = globalDeckPref ?? !isMobileViewport;
  const toggleGlobalDeck = useCallback(() => {
    setGlobalDeckPref((prev) => !(prev ?? !isMobileViewport));
  }, [isMobileViewport]);
  const [isWatchlistCollapsed, setIsWatchlistCollapsed] = useState<boolean>(false);
  const [isQuickRailOpen, setIsQuickRailOpen] = useState<boolean>(true);
  const [isMobileDeskDrawerOpen, setIsMobileDeskDrawerOpen] = useState<boolean>(false);
  const [isCommandSearchOpen, setIsCommandSearchOpen] = useState<boolean>(false);
  const [newsChapterJump, setNewsChapterJump] = useState<NewsChapterJumpRequest | null>(null);
  const [activeLiveNewsForAi, setActiveLiveNewsForAi] = useState<LiveMarketNewsItem | null>(null);
  const [allocationAiSummary, setAllocationAiSummary] = useState<string | null>(null);
  const [originLiveNews, setOriginLiveNews] = useState<LiveMarketNewsItem | null>(null);
  const [customAiMetrics, setCustomAiMetrics] = useState<CustomStockAiMetrics | null>(null);
  const [timeMachineToDeskSetup, setTimeMachineToDeskSetup] =
    useState<TimeMachineTradeSetup | null>(null);
  const [deskToTimeMachineSetup, setDeskToTimeMachineSetup] =
    useState<TimeMachineTradeSetup | null>(null);
  const [terminalTabJump, setTerminalTabJump] = useState<{
    tab: TerminalTab;
    seq: number;
  } | null>(null);
  const [activeHistoryState, setActiveHistoryState] = useState<{
    ticker: string;
    points: MarketHistoryPoint[];
  }>({ ticker: "", points: [] });

  const handleActiveHistoryChange = useCallback(
    (ticker: string, points: MarketHistoryPoint[]) => {
      setActiveHistoryState({ ticker, points });
    },
    []
  );

  const {
    customWatchlist,
    watchlistNotes,
    addToWatchlist,
    toggleWatchlist,
    saveWatchlistMeta,
    paperPendingOrders,
    priceAlerts,
    addPriceAlertRule,
    togglePriceAlertRule,
    removePriceAlertRule,
    canvasWorkspace,
    canvasTheme,
    buildThesisBoardFromNews,
  } = useUserCloudData();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isWatchlistFull = customWatchlist.length >= MAX_CUSTOM_WATCHLIST;

  const {
    messages: aiMessages,
    customApiKey: aiCustomApiKey,
    setCustomApiKey: setAiCustomApiKey,
    warningMsg: aiWarningMsg,
    isLoading: isAiLoading,
    sendMessage: sendAiMessage,
    clearMessages: clearAiMessages,
  } = useAiChat();

  const activeCanvasStockTickers = useMemo(() => {
    if (!canvasWorkspace) return [];
    const activeBoard =
      canvasWorkspace.boards.find((b) => b.id === canvasWorkspace.activeBoardId) ??
      canvasWorkspace.boards[0];
    if (!activeBoard) return [];
    return activeBoard.nodes
      .filter((n): n is Extract<typeof n, { type: "stock" }> => n.type === "stock")
      .map((n) => n.ticker)
      .slice(0, 20);
  }, [canvasWorkspace]);

  const activeAlertTickers = useMemo(
    () => priceAlerts.filter((r) => r.enabled).map((r) => r.ticker),
    [priceAlerts]
  );

  const trackedTickers = useMemo(
    () =>
      Array.from(
        new Set([
          selectedTicker,
          ...customWatchlist,
          ...activeCanvasStockTickers,
          ...activeAlertTickers,
        ])
      ),
    [selectedTicker, customWatchlist, activeCanvasStockTickers, activeAlertTickers]
  );

  const { quotes, macroTickers, isMacroFallback, isLoading, provider, marketStatus } =
    useMarketData(trackedTickers);

  const globalMarkets = useGlobalMarkets(
    provider,
    currentMode === "terminal" && isGlobalDeckOpen
  );

  const physicalCorridors = useCorridors(
    currentMode === "berita" || (currentMode === "terminal" && isGlobalDeckOpen)
  );

  const globalNews = useGlobalNews(provider, currentMode === "berita");

  const liveNews = useLiveNews(provider, customWatchlist, isHydrated);

  const { toast: pendingOrderToast, dismissToast: dismissPendingOrderToast } =
    usePaperPendingOrderWatcher(quotes, currentMode === "terminal");

  const handleAddToWatchlist = (ticker: string) => {
    addToWatchlist(ticker);
  };

  const handleToggleWatchlist = (ticker: string) => {
    toggleWatchlist(ticker);
  };

  const handleSaveWatchlistMeta = (ticker: string, meta: WatchlistEntryMeta | null) => {
    saveWatchlistMeta(ticker, meta);
  };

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

  const runAiAnalysis = (
    prompt: string,
    overrideArticle?: AiArticleContext,
    overrideAllocationSummary?: string
  ) => {
    setIsAiModalOpen(true);
    const ctx: AiMarketContext = {
      ...activeAiContext,
      ...(overrideArticle ? { article: overrideArticle } : {}),
      ...(overrideAllocationSummary ? { allocationSummary: overrideAllocationSummary } : {}),
    };
    void sendAiMessage(prompt, ctx);
  };

  // Helper to update URL params via Next.js router without full reload
  const updateUrlParams = useCallback(
    (updates: {
      mode?: AppMode;
      ticker?: string | null;
      board?: string | null;
      view?: "riset" | "pasar" | null;
    }) => {
      const targetUrl = buildWorkspacePath({
        pathname,
        currentSearchParams: searchParams,
        mode: updates.mode,
        ticker: updates.ticker,
        board: updates.board,
        view: updates.view,
      });
      router.replace(targetUrl, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const handleCanvasBoardChange = useCallback(
    (boardId: string) => {
      updateUrlParams({
        mode: "canvas",
        board: boardId,
      });
    },
    [updateUrlParams]
  );

  const handleModeChange = (mode: AppMode) => {
    if (mode !== currentMode) {
      beginModeChunkLoading(mode, "switch");
    }
    if (mode === "canvas") {
      setIsAiModalOpen(false);
      updateUrlParams({
        mode: "canvas",
        board: requestedBoardId,
        view: null,
      });
    } else if (mode === "terminal") {
      updateUrlParams({
        mode: "terminal",
        ticker: selectedTicker,
        board: null,
      });
    } else {
      setOriginLiveNews(null);
      updateUrlParams({
        mode: "berita",
        board: null,
        view: null,
      });
    }
  };

  const scrollToResearchWorkstation = useCallback(() => {
    document
      .getElementById("terminal-research-workstation")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scrollToGlobalDeck = useCallback(() => {
    if (!isGlobalDeckOpen) {
      setGlobalDeckPref(true);
      setTimeout(() => {
        document
          .getElementById("terminal-global-deck")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } else {
      document
        .getElementById("terminal-global-deck")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [isGlobalDeckOpen]);

  const handleAskAiGlobalHub = (hub: GlobalMarketHubSnapshot) => {
    setActiveLiveNewsForAi(null);
    setAllocationAiSummary(null);
    const stockSummary = hub.stocks
      .map(
        (s) =>
          `${s.displayTicker} (${s.name}) ${formatGlobalCurrency(s.price, s.currency)} (${formatPersen(
            s.changePercent,
            1,
            true
          )})`
      )
      .join(", ");
    const idxText = `${hub.primaryIndex.name} di ${formatGlobalIndexValue(
      hub.primaryIndex.value
    )} (${formatPersen(hub.primaryIndex.changePercent, 2, true)})`;
    const prompt =
      hub.id === "ID"
        ? `Analisis sentimen IHSG saat ini (${idxText}) dan saham penggerak utamanya (${stockSummary}). Apa strategi selektif yang masuk akal untuk investor BEI?`
        : `Pasar ${hub.countryName} (${hub.exchange}, status ${hub.session.statusLabel}) mencatat ${idxText} dengan saham unggulan: ${stockSummary}. Bedah dampak sentimen dan aliran dana asing (foreign flow) dari pergerakan ini terhadap IHSG dan sektor-sektor utama di BEI.`;
    runAiAnalysis(prompt);
  };

  const handleAskAiGlobalNews = (item: GlobalNewsItem, chapter: GlobalNewsChapterData) => {
    setActiveLiveNewsForAi(null);
    setAllocationAiSummary(null);
    const tickersText = chapter.sensitiveBeiTickers.join(", ");
    const overrideArticle: AiArticleContext = {
      title: item.title,
      category: `GLOBAL_${chapter.id}`,
      catalyst: `Radar Global 3D — Bab ${chapter.numberLabel} ${chapter.title} (${item.publisher}, ${item.publishedWib})`,
      summary: item.summary || chapter.transmissionNote,
      overallImpact: `Jalur transmisi: ${chapter.transmissionNote} Emiten sensitif BEI: ${tickersText}`,
      isLive: !item.isFallback,
      publisher: item.publisher,
      publishedWib: item.publishedWib,
      link: item.link,
      tickers: item.impactTickers.length > 0 ? item.impactTickers : chapter.sensitiveBeiTickers,
    };
    const prompt =
      item.language === "EN"
        ? `Terjemahkan inti berita global kawasan ${chapter.title} ini ke Bahasa Indonesia secara ringkas, lalu bedah dampak transmisinya ke IHSG, Rupiah, dan emiten BEI sensitif (${tickersText}): "${item.title}"`
        : `Bedah dampak berita kawasan ${chapter.title} ini terhadap IHSG dan emiten BEI terkait (${tickersText}): "${item.title}"`;
    runAiAnalysis(prompt, overrideArticle);
  };

  const handleSelectTickerSymbol = useCallback(
    (symbol: string) => {
      if (currentMode === "berita") {
        const chapterId = mapMacroSymbolToNewsChapter(symbol);
        setNewsChapterJump({ chapterId, nonce: Date.now() });
      } else {
        scrollToGlobalDeck();
      }
    },
    [currentMode, scrollToGlobalDeck]
  );

  const scrollToEditorialPaper = useCallback(() => {
    document
      .getElementById("editorial-paper-section")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scrollToNewsWorldHero = useCallback(() => {
    document
      .getElementById("news-world-hero")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // Navigate from News ticker link to Terminal without altering custom watchlist unexpectedly
  const handleSelectStockFromNews = (
    ticker: string,
    _newsId: string,
    _newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => {
    if (currentMode !== "terminal") {
      beginModeChunkLoading("terminal", "switch");
    }
    setOriginLiveNews(liveItem || null);
    updateUrlParams({
      mode: "terminal",
      ticker,
      board: null,
      view: null,
    });
    setTimeout(() => {
      document
        .getElementById("terminal-research-workstation")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  // Select stock with auto-scroll to chart on mobile layout
  const handleSelectTicker = (ticker: string) => {
    if (currentMode !== "terminal") {
      beginModeChunkLoading("terminal", "switch");
    }
    updateUrlParams({
      mode: "terminal",
      ticker,
      board: null,
      view: null,
    });
    setTimeout(() => {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        document.getElementById("terminal-chart-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 40);
  };

  const handleBackToLiveNews = () => {
    if (currentMode !== "berita") {
      beginModeChunkLoading("berita", "switch");
    }
    setOriginLiveNews(null);
    updateUrlParams({
      mode: "berita",
    });
  };

  const isLight =
    currentMode === "berita" || (currentMode === "canvas" && canvasTheme === "warm");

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
        liveNewsItems: liveNews.items,
        customWatchlist,
        triggeredPriceAlerts: evaluatedPriceAlerts.triggered,
      }),
    [
      watchlistBuySummary,
      paperPendingOrders,
      liveNews.items,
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

  const workspacePreset: TerminalWorkspacePreset = useMemo(() => {
    const isQuickVisible = isQuickRailOpen && !isAiModalOpen;
    if (isWatchlistCollapsed && !isQuickVisible) return "focus";
    if (!isWatchlistCollapsed && isQuickVisible) return "full";
    return "standard";
  }, [isWatchlistCollapsed, isQuickRailOpen, isAiModalOpen]);

  const handleSelectWorkspacePreset = useCallback((preset: TerminalWorkspacePreset) => {
    if (preset === "focus") {
      setIsWatchlistCollapsed(true);
      setIsQuickRailOpen(false);
    } else if (preset === "standard") {
      setIsWatchlistCollapsed(false);
      setIsQuickRailOpen(false);
    } else {
      setIsWatchlistCollapsed(false);
      setIsQuickRailOpen(true);
      setIsAiModalOpen(false);
    }
  }, []);

  // Pintasan keyboard Terminal Workstation (⌘K/Ctrl+K, S, G, [, ], F)
  useEffect(() => {
    if (currentMode !== "terminal") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setIsCommandSearchOpen((prev) => !prev);
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey || isCommandSearchOpen) return;

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase();
      if (
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (key === "escape" && isMobileDeskDrawerOpen) {
        event.preventDefault();
        setIsMobileDeskDrawerOpen(false);
        return;
      }

      if (key === "s") {
        event.preventDefault();
        setIsCommandSearchOpen(true);
      } else if (key === "g") {
        event.preventDefault();
        toggleGlobalDeck();
      } else if (key === "[") {
        event.preventDefault();
        setIsWatchlistCollapsed((prev) => !prev);
      } else if (key === "]") {
        event.preventDefault();
        if (isXlDesktop) {
          setIsQuickRailOpen((prev) => !prev);
        } else {
          setIsMobileDeskDrawerOpen((prev) => !prev);
        }
      } else if (key === "f") {
        event.preventDefault();
        if (isWatchlistCollapsed && !isQuickRailOpen) {
          setIsWatchlistCollapsed(false);
          setIsQuickRailOpen(true);
        } else {
          setIsWatchlistCollapsed(true);
          setIsQuickRailOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    currentMode,
    isCommandSearchOpen,
    isWatchlistCollapsed,
    isQuickRailOpen,
    isMobileDeskDrawerOpen,
    isXlDesktop,
    toggleGlobalDeck,
  ]);

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-[colors,padding] duration-200 ${
        isLight
          ? "bg-[#FBFBFA] text-[#1D1F23]"
          : "bg-[#080A0F] text-slate-100"
      } ${isAiModalOpen ? "xl:pr-[440px]" : ""}`}
    >
      {/* 1. Strip status data tipis (disembunyikan di Mode Canvas agar meja riset full-height) */}
      {currentMode !== "canvas" && (
        <div
          className={`relative z-10 px-4 py-1 text-center text-xs font-sans border-b select-none transition-colors ${
            isLight
              ? "bg-[#F4F2EC] border-[#E3DFD5] text-[#5A6068]"
              : "bg-[#070A12] border-white/[0.06] text-slate-400"
          }`}
        >
          {provider === "yahoo" ? (
            <div className="flex items-center justify-center space-x-2">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isLight ? "bg-[#0D6343]" : "bg-[#22C55E]"
                }`}
              ></span>
              <span className="truncate">
                Live Yahoo Finance &bull; Market Research BEI &amp; 3D Global Pulse
              </span>
            </div>
          ) : (
            <span>Mode data ilustrasi (bukan harga pasar)</span>
          )}
        </div>
      )}

      {/* 2. Orbital Velocity Telemetry Ribbon (disembunyikan di Mode Canvas agar ruang kerja lapang) */}
      {currentMode !== "canvas" && (
        <div className="relative z-10">
          <MarketTicker
            provider={provider}
            tickers={macroTickers}
            isMacroFallback={isMacroFallback}
            isLoading={isLoading}
            theme={isLight ? "light" : "dark"}
            onSelectSymbol={handleSelectTickerSymbol}
          />
        </div>
      )}

      {/* 3. Header navigasi permanen dengan toggle Berita/Terminal */}
      <Navbar
        currentMode={currentMode}
        onModeChange={handleModeChange}
        onOpenAiModal={() => setIsAiModalOpen((prev) => !prev)}
        watchlistBuySummary={watchlistBuySummary}
        alertSummary={alertSummary}
        pendingOrders={paperPendingOrders}
        priceAlerts={priceAlerts}
        triggeredAlertRuleIds={evaluatedPriceAlerts.triggeredIds}
        activeTicker={selectedTicker}
        quotes={quotes}
        onAddPriceAlert={addPriceAlertRule}
        onTogglePriceAlert={togglePriceAlertRule}
        onRemovePriceAlert={removePriceAlertRule}
        onSelectBuySignalTicker={handleSelectTicker}
        onSelectAlertNews={(item) => {
          const targetTicker = item.tickers[0];
          if (targetTicker) {
            handleSelectStockFromNews(targetTicker, "", item.title, item);
          } else {
            handleModeChange("berita");
          }
        }}
        browserAlertsEnabled={browserAlertsEnabled}
        onToggleBrowserAlerts={handleToggleBrowserAlerts}
        surfaceTheme={isLight ? "light" : "dark"}
      />

      {/* 3b. Banner sinkronisasi data Guest -> Cloud (tampil halus saat user baru login & ada data lokal) */}
      <GuestSyncBanner isLight={isLight} />

      {/* 3c. Transisi sinematik pasca-OAuth & Smart Threshold Loading Curtain */}
      <PostLoginTransitionOverlay targetMode={currentMode} />
      <SmartTransitionCurtain />

      {/* 4. Area Konten Utama */}
      <main
        className={`flex-1 w-full mx-auto ${
          currentMode === "terminal"
            ? "max-w-[1680px] px-2 sm:px-3 py-2"
            : "w-full"
        }`}
      >
        {currentMode === "canvas" ? (
          <ResearchCanvasWorkspace
            provider={provider}
            quotes={quotes}
            liveNewsItems={liveNews.items}
            macroTickers={macroTickers}
            requestedBoardId={requestedBoardId}
            onActiveBoardChange={handleCanvasBoardChange}
            onOpenTickerInTerminal={handleSelectTicker}
          />
        ) : currentMode === "terminal" ? (
          /* TAMPILAN UNIFIED WORKSTATION TERMINAL (3D GLOBE + IKHTISAR + RISET SAHAM) */
          <MotionConfig reducedMotion="user">
            <TerminalAmbientBackdrop
              isMarketOpen={marketStatus.isOpen}
              activeChangePercent={quickRailStockMeta.changePercent}
            />
            <TerminalCursorField />
            <div className="relative z-10 flex flex-col gap-2">
              {/* Top Sub-Bar: Toggle Radar Global 3D (G) + Command Search (⌘K / S) + Workspace Layout Presets */}
              <TerminalTopBar
                isGlobalDeckOpen={isGlobalDeckOpen}
                onToggleGlobalDeck={toggleGlobalDeck}
                onJumpToResearch={scrollToResearchWorkstation}
                workspacePreset={workspacePreset}
                onSelectWorkspacePreset={handleSelectWorkspacePreset}
                onOpenCommandSearch={() => setIsCommandSearchOpen(true)}
                selectedTicker={selectedTicker}
                marketStatus={marketStatus}
              />

              {/* LAYER ATAS (COLLAPSIBLE): 3D WORLD GLOBE + IKHTISAR PASAR DENGAN SCROLL-LINKED PARALLAX */}
              <AnimatePresence initial={false}>
                {isGlobalDeckOpen && (
                  <motion.div
                    key="unified-global-deck"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: EASE_TERMINAL }}
                    className="relative z-10"
                  >
                    <UnifiedGlobalCommandDeck
                      hubs={globalMarkets.hubs}
                      isGlobalFallback={globalMarkets.isFallback}
                      isGlobalLoading={globalMarkets.isLoading}
                      onRefreshGlobal={globalMarkets.refresh}
                      provider={provider}
                      quotes={quotes}
                      macroTickers={macroTickers}
                      customWatchlist={customWatchlist}
                      watchlistNotes={watchlistNotes}
                      liveNewsItems={liveNews.items}
                      corridorSnapshot={physicalCorridors.snapshot}
                      onSelectBeiStock={handleSelectTicker}
                      onAskAiGlobalHub={handleAskAiGlobalHub}
                      onJumpToResearch={scrollToResearchWorkstation}
                      onSwitchToNews={() => handleModeChange("berita")}
                      onOpenScreener={() => {
                        setTerminalTabJump({ tab: "screener", seq: Date.now() });
                        setTimeout(() => {
                          document
                            .getElementById("terminal-tabs-deck")
                            ?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }, 50);
                      }}
                      defaultRightTab={preferBeiOverviewTab ? "bei" : "country"}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* LAYER BAWAH (ELEVATED PARALLAX CURTAIN): CORE RESEARCH WORKSTATION BEI */}
              <section
                id="terminal-research-workstation"
                aria-label="Workstation Riset Saham BEI"
                className={`relative z-20 scroll-mt-14 transition-all ${
                  isGlobalDeckOpen
                    ? "-mt-1 pt-2 px-1 sm:px-1.5 pb-1 rounded-t-[4px] bg-[#080A0F] border-t border-[#1B2230]"
                    : ""
                }`}
              >
                {isGlobalDeckOpen && (
                  <div className="flex items-center justify-end px-0.5 pb-1.5 text-[11px] font-sans">
                    <button
                      type="button"
                      onClick={scrollToGlobalDeck}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#0F131C] hover:bg-[#161E2B] border border-[#1B2230] text-slate-400 hover:text-[#2DD4BF] transition text-[10.5px]"
                    >
                      <ArrowUp className="w-3 h-3" aria-hidden="true" />
                      <span>Kembali ke Globe 3D</span>
                    </button>
                  </div>
                )}

                <div className="flex-1 min-w-0 w-full flex flex-col lg:flex-row gap-1 items-start">
                  {/* Kolom Kiri: Watchlist + LeftIntelligenceDock (Snowflake, Teknikal, Pivot, ARA/ARB) */}
                  <div
                    id="terminal-watchlist-section"
                    className={`order-2 lg:order-1 w-full shrink-0 flex flex-col gap-1 ${
                      isWatchlistCollapsed ? "hidden" : "lg:w-[276px]"
                    }`}
                  >
                    <div className="w-full h-[480px] lg:h-[510px]">
                      <TerminalWatchlist
                        selectedTicker={selectedTicker}
                        onSelectTicker={handleSelectTicker}
                        quotes={quotes}
                        provider={provider}
                        customWatchlist={customWatchlist}
                        watchlistNotes={watchlistNotes}
                        onToggleWatchlist={handleToggleWatchlist}
                        onAddToWatchlist={handleAddToWatchlist}
                        maxWatchlistSize={MAX_CUSTOM_WATCHLIST}
                      />
                    </div>
                    <LeftIntelligenceDock
                      ticker={selectedTicker}
                      quote={quotes[selectedTicker]}
                      historyPoints={
                        activeHistoryState.ticker === selectedTicker
                          ? activeHistoryState.points
                          : []
                      }
                      targetBuyPrice={watchlistNotes[selectedTicker]?.targetBuyPrice}
                      onSetTargetBuyPrice={(t, price) => {
                        const existing = watchlistNotes[t];
                        handleSaveWatchlistMeta(t, {
                          ...(existing || {}),
                          targetBuyPrice: price,
                        });
                      }}
                    />
                  </div>

                  {/* Kolom Utama: Grafik + Health Ribbon + Panel Tab Analisis (tampil paling atas di HP) */}
                  <div
                    id="terminal-chart-section"
                    className="order-1 lg:order-2 scroll-mt-16 flex-1 min-w-0 w-full min-h-[760px]"
                  >
                    {/* Tombol cepat ganti emiten di HP (langsung buka Command Search) */}
                    <div className="lg:hidden mb-1.5">
                      <button
                        type="button"
                        onClick={() => setIsCommandSearchOpen(true)}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#0F131C] hover:bg-[#161C29] border border-white/[0.07] rounded-lg text-xs font-sans text-slate-300 hover:text-white flex items-center justify-between transition"
                      >
                        <div className="flex items-center space-x-2">
                          <Search className="w-3.5 h-3.5 text-[#2DD4BF]" />
                          <span className="text-slate-400">Saham aktif:</span>
                          <span className="font-mono text-white font-bold text-sm">{selectedTicker}</span>
                        </div>
                        <span className="text-[#2DD4BF] font-medium text-[11px]">
                          Cari &amp; ganti saham →
                        </span>
                      </button>
                    </div>

                    <TerminalMainPane
                      selectedTicker={selectedTicker}
                      originLiveNews={originLiveNews}
                      liveNewsItems={liveNews.items}
                      onSelectTicker={handleSelectTicker}
                      onBackToLiveNews={handleBackToLiveNews}
                      onCloseOriginPanel={() => setOriginLiveNews(null)}
                      onAskAiStock={(t) => {
                        setActiveLiveNewsForAi(null);
                        setAllocationAiSummary(null);
                        const p = quotes[t]?.price ?? STOCKS_DATA.find((s) => s.ticker === t)?.currentPrice ?? 0;
                        runAiAnalysis(`Evaluasi valuasi, kekuatan, dan risiko saham ${t} pada harga ${formatRupiah(p)}.`);
                      }}
                      onAskAiTerminalNews={(item) => {
                        setActiveLiveNewsForAi(null);
                        setAllocationAiSummary(null);
                        runAiAnalysis(
                          `Bedah dampak berita "${item.title}" terhadap prospek & valuasi saham ${selectedTicker}.`,
                          buildLiveNewsArticleContext(item)
                        );
                      }}
                      onAskAiCompare={(tickers) => {
                        setActiveLiveNewsForAi(null);
                        setAllocationAiSummary(null);
                        runAiAnalysis(
                          `Bandingkan saham ${tickers.join(" vs ")} dari sisi valuasi P/E, PBV, Dividend Yield, ROE, DER, dan prospek risikonya.`
                        );
                      }}
                      onAskAiAllocation={(summaryText) => {
                        setActiveLiveNewsForAi(null);
                        setAllocationAiSummary(summaryText);
                        runAiAnalysis(
                          "Evaluasi rencana alokasi portofolio Watchlist ini dari sisi keseimbangan sektor, valuasi P/E-PBV, potensi dividen, dan risiko konsentrasinya.",
                          undefined,
                          summaryText
                        );
                      }}
                      onCustomAiMetrics={setCustomAiMetrics}
                      onActiveHistoryChange={handleActiveHistoryChange}
                      isInWatchlist={customWatchlist.includes(selectedTicker)}
                      isWatchlistFull={isWatchlistFull}
                      onToggleWatchlist={handleToggleWatchlist}
                      quote={quotes[selectedTicker]}
                      allQuotes={quotes}
                      customWatchlist={customWatchlist}
                      watchlistNotes={watchlistNotes}
                      onSaveWatchlistMeta={handleSaveWatchlistMeta}
                      isQuickRailOpen={isQuickRailOpen && !isAiModalOpen}
                      onToggleQuickRail={() => setIsQuickRailOpen((o) => !o)}
                      provider={provider}
                      marketStatus={marketStatus}
                      syncedTradeSetup={deskToTimeMachineSetup}
                      onApplySetupToRiskDesk={(setup) => {
                        setTimeMachineToDeskSetup(setup);
                        if (isXlDesktop) {
                          setIsQuickRailOpen(true);
                        } else {
                          setIsMobileDeskDrawerOpen(true);
                        }
                      }}
                      tabJumpSignal={terminalTabJump}
                      macroTickers={macroTickers}
                      onOpenCanvas={() => handleModeChange("canvas")}
                    />
                  </div>

                  {/* Kolom Kanan: Quick Research Rail + RightTradingDeskDock (hanya di-mount pada xl >=1280px agar 0 duplikat ID saat drawer mobile terbuka) */}
                  {isXlDesktop && isQuickRailOpen && !isAiModalOpen && (
                    <div className="hidden xl:flex lg:order-3 flex-col gap-1 w-[264px] shrink-0">
                      <QuickResearchRail
                        ticker={selectedTicker}
                        companyName={quickRailStockMeta.companyName}
                        currentPrice={quickRailStockMeta.price}
                        dividendYield={quickRailStockMeta.dividendYield}
                        fairValuePrice={quickRailStockMeta.targetMeanPrice}
                        targetBuyPrice={watchlistNotes[selectedTicker]?.targetBuyPrice}
                        note={watchlistNotes[selectedTicker]?.note}
                        watchlistBuySummary={watchlistBuySummary}
                        liveNewsItems={liveNews.items}
                        onSaveWatchlistMeta={handleSaveWatchlistMeta}
                        onQuickAddAlert={addPriceAlertRule}
                        onSelectTicker={handleSelectTicker}
                        onClose={() => setIsQuickRailOpen(false)}
                      />
                      <RightTradingDeskDock
                        ticker={selectedTicker}
                        currentPrice={quickRailStockMeta.price}
                        fairValuePrice={quickRailStockMeta.targetMeanPrice}
                        quotes={quotes}
                        onSelectTicker={handleSelectTicker}
                        syncedTradeSetup={timeMachineToDeskSetup}
                        ihsgChangePercent={ihsgChangePercent}
                        onOpenTimeMachine={(setup) => {
                          setDeskToTimeMachineSetup(setup);
                          setTerminalTabJump({ tab: "timemachine", seq: Date.now() });
                          document
                            .getElementById("terminal-tabs-deck")
                            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                        }}
                      />
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Headless Pending Order Execution Toast (berjalan di semua ukuran layar & preset) */}
            <AnimatePresence>
              {pendingOrderToast && (
                <motion.div
                  key="headless-paper-order-toast"
                  role="status"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.2 }}
                  className={`fixed bottom-12 right-3 sm:right-5 z-50 max-w-sm px-3.5 py-2 rounded-[6px] border shadow-2xl text-xs font-sans flex items-center gap-2.5 transition-[right] duration-200 ${
                    isAiModalOpen ? "xl:right-[456px]" : ""
                  } ${
                    pendingOrderToast.kind === "ok"
                      ? "bg-[#0D1E1B]/95 border-[#22C55E]/45 text-[#86EFAC]"
                      : "bg-[#221015]/95 border-[#EF4444]/45 text-[#FCA5A5]"
                  }`}
                >
                  <span className="leading-snug">{pendingOrderToast.text}</span>
                  <button
                    type="button"
                    onClick={dismissPendingOrderToast}
                    aria-label="Tutup notifikasi order"
                    className="p-0.5 rounded hover:bg-white/10 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Slide-Over Trading Desk & Lot Drawer untuk layar <1280px (Mobile, Tablet, Laptop) */}
            <AnimatePresence>
              {!isXlDesktop && isMobileDeskDrawerOpen && (
                <div
                  className="fixed inset-0 z-50 xl:hidden flex justify-end"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Desk Trading, Kalkulator Lot dan Paper Trading"
                >
                  <motion.div
                    key="mobile-desk-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setIsMobileDeskDrawerOpen(false)}
                    className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
                  />
                  <motion.aside
                    key="mobile-desk-panel"
                    variants={MOBILE_DESK_DRAWER_VARIANTS}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    transition={MOBILE_DESK_SPRING}
                    className="relative z-10 w-[min(92vw,340px)] h-full bg-[#080A0F] border-l border-[#1B2230] shadow-2xl flex flex-col overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 border-b border-[#1B2230] bg-[#0C1017] flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-bold text-[#2DD4BF]">
                          {selectedTicker}
                        </span>
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          Desk Trading &amp; Kalkulator Lot
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsMobileDeskDrawerOpen(false)}
                        aria-label="Tutup drawer Desk Trading"
                        className="h-8 w-8 rounded-[4px] border border-[#1E2736] bg-[#111622] hover:bg-[#1A2232] text-slate-300 hover:text-white flex items-center justify-center transition"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div
                      className="flex-1 overflow-y-auto p-2.5 space-y-2.5 pb-12"
                      style={{ colorScheme: "dark" }}
                    >
                      <QuickResearchRail
                        ticker={selectedTicker}
                        companyName={quickRailStockMeta.companyName}
                        currentPrice={quickRailStockMeta.price}
                        dividendYield={quickRailStockMeta.dividendYield}
                        fairValuePrice={quickRailStockMeta.targetMeanPrice}
                        targetBuyPrice={watchlistNotes[selectedTicker]?.targetBuyPrice}
                        note={watchlistNotes[selectedTicker]?.note}
                        watchlistBuySummary={watchlistBuySummary}
                        liveNewsItems={liveNews.items}
                        onSaveWatchlistMeta={handleSaveWatchlistMeta}
                        onQuickAddAlert={addPriceAlertRule}
                        onSelectTicker={(t) => {
                          handleSelectTicker(t);
                          setIsMobileDeskDrawerOpen(false);
                        }}
                        onClose={() => setIsMobileDeskDrawerOpen(false)}
                      />
                      <RightTradingDeskDock
                        ticker={selectedTicker}
                        currentPrice={quickRailStockMeta.price}
                        fairValuePrice={quickRailStockMeta.targetMeanPrice}
                        quotes={quotes}
                        onSelectTicker={(t) => {
                          handleSelectTicker(t);
                          setIsMobileDeskDrawerOpen(false);
                        }}
                        syncedTradeSetup={timeMachineToDeskSetup}
                        ihsgChangePercent={ihsgChangePercent}
                        onOpenTimeMachine={(setup) => {
                          setDeskToTimeMachineSetup(setup);
                          setTerminalTabJump({ tab: "timemachine", seq: Date.now() });
                          setIsMobileDeskDrawerOpen(false);
                          document
                            .getElementById("terminal-tabs-deck")
                            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                        }}
                      />
                    </div>
                  </motion.aside>
                </div>
              )}
            </AnimatePresence>

            {/* Persistent Bottom Utility Dock ala Rax Trade */}
            <TerminalBottomDock
              selectedTicker={selectedTicker}
              activePrice={quickRailStockMeta.price}
              changePercent={quickRailStockMeta.changePercent}
              provider={provider}
              isGlobalDeckOpen={isGlobalDeckOpen}
              isWatchlistVisible={!isWatchlistCollapsed}
              isQuickRailVisible={
                isXlDesktop ? isQuickRailOpen && !isAiModalOpen : isMobileDeskDrawerOpen
              }
              isAiModalOpen={isAiModalOpen}
              watchlistCount={customWatchlist.length}
              actionableSignalCount={watchlistBuySummary.totalActionable}
              onToggleGlobalDeck={toggleGlobalDeck}
              onToggleWatchlistPane={() => setIsWatchlistCollapsed((prev) => !prev)}
              onToggleQuickRail={() => {
                if (!isXlDesktop) {
                  setIsMobileDeskDrawerOpen((prev) => !prev);
                  return;
                }
                if (isAiModalOpen) {
                  setIsAiModalOpen(false);
                  setIsQuickRailOpen(true);
                } else {
                  setIsQuickRailOpen((prev) => !prev);
                }
              }}
              onToggleAiModal={() => setIsAiModalOpen((prev) => !prev)}
              onOpenCommandSearch={() => setIsCommandSearchOpen(true)}
            />

            {/* Global Command-Palette Stock Search (⌘K / S) */}
            {isCommandSearchOpen && (
              <TerminalCommandSearch
                isOpen={isCommandSearchOpen}
                onClose={() => setIsCommandSearchOpen(false)}
                selectedTicker={selectedTicker}
                onSelectTicker={handleSelectTicker}
                quotes={quotes}
                provider={provider}
                customWatchlist={customWatchlist}
                isWatchlistFull={isWatchlistFull}
                onToggleWatchlist={handleToggleWatchlist}
              />
            )}
          </MotionConfig>
        ) : (
          /* TAMPILAN BERITA: FULL-BLEED FT EDITORIAL 3D GLOBE + INTERACTIVE INK TRAIL CURSOR */
          <MotionConfig reducedMotion="user">
            <EditorialCursorField />
            <div className="w-full">
              <NewsWorldScrollytelling
                globalItems={globalNews.items}
                domesticItems={liveNews.items}
                corridorSnapshot={physicalCorridors.snapshot}
                isLoading={globalNews.isLoading}
                isFallback={globalNews.isFallback}
                updatedAtWib={globalNews.updatedAtWib || liveNews.updatedAtWib}
                onRefresh={globalNews.refresh}
                onSelectBeiStock={handleSelectTicker}
                onAskAiGlobalNews={handleAskAiGlobalNews}
                onJumpToEditorial={scrollToEditorialPaper}
                jumpRequest={newsChapterJump}
              />

              <EditorialPaperCurtain onBackToGlobe={scrollToNewsWorldHero}>
                <NewsView
                  provider={provider}
                  quotes={quotes}
                  macroTickers={macroTickers}
                  isMacroFallback={isMacroFallback}
                  isMacroLoading={isLoading}
                  liveNewsItems={liveNews.items}
                  isLiveNewsLoading={liveNews.isLoading}
                  liveNewsUpdatedAtWib={liveNews.updatedAtWib}
                  onRefreshLiveNews={liveNews.refresh}
                  watchlistTickers={customWatchlist}
                  watchlistNotes={watchlistNotes}
                  onOpenTerminalWatchlist={() => handleModeChange("terminal")}
                  aiMarketBrief={liveNews.aiBrief}
                  aiBriefNotice={liveNews.aiBriefNotice}
                  isAiBriefLoading={liveNews.isAiBriefLoading}
                  onRequestAiBrief={(items, tickers) => {
                    void liveNews.requestAiBrief(items, tickers, aiCustomApiKey);
                  }}
                  onSelectStockFromNews={handleSelectStockFromNews}
                  onBuildThesisBoardFromNews={(story) => {
                    const res = buildThesisBoardFromNews(story, quotes, macroTickers);
                    if (res.created) {
                      handleModeChange("canvas");
                    }
                  }}
                  onAskAiLiveNews={(item) => {
                    setAllocationAiSummary(null);
                    setActiveLiveNewsForAi(item);
                    runAiAnalysis(
                      `Bedah dampak pasar & saham terkait dari berita: "${item.title}"`,
                      buildLiveNewsArticleContext(item)
                    );
                  }}
                  isAiModalOpen={isAiModalOpen}
                  hideEmbeddedTicker
                />
              </EditorialPaperCurtain>
            </div>
          </MotionConfig>
        )}
      </main>

      {/* 5. Footer Bersih yang Menyesuaikan Tema (disembunyikan di Mode Canvas agar full-viewport) */}
      {currentMode !== "canvas" && (
        <footer
          className={`relative z-10 border-t py-4 text-xs font-sans transition-colors ${
            isLight
              ? "border-[#E5E5DC] bg-[#F3F3ED] text-[#6A7078]"
              : "border-white/[0.07] bg-[#080A0F] text-slate-400 pb-14"
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
              <span className={`font-mono font-semibold ${isLight ? "text-[#1A1C1E]" : "text-slate-200"}`}>
                StocksSense
              </span>
              <span>|</span>
              <span>Riset pasar modal dan simulasi emiten saham</span>
              <span className="hidden sm:inline">&bull;</span>
              <span>
                Built by{" "}
                <a
                  href="https://github.com/christianlandrawicaksono-collab"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`font-medium underline underline-offset-4 transition-colors ${
                    isLight
                      ? "text-[#1D1F23] decoration-[#C9C3B7] hover:text-[#0D7680] hover:decoration-[#0D7680]"
                      : "text-slate-200 decoration-white/20 hover:text-[#2DD4BF] hover:decoration-[#2DD4BF]"
                  }`}
                >
                  Christian Landra W
                </a>
              </span>
            </div>

            <div className="text-center sm:text-right">
              <span>
                {provider === "yahoo"
                  ? "Harga & riwayat: Yahoo Finance (~10 menit tertunda); simulasi DCA & rasio profil memakai data acuan."
                  : "Data ilustrasi untuk riset antarmuka dan simulasi strategi kuartalan."}
              </span>
            </div>
          </div>
        </footer>
      )}

      {/* 6. Side Panel Konsultasi AI Gemini */}
      {isAiModalOpen && (
        <GeminiAiModal
          isOpen={isAiModalOpen}
          onClose={() => setIsAiModalOpen(false)}
          context={activeAiContext}
          messages={aiMessages}
          isLoading={isAiLoading}
          warningMsg={aiWarningMsg}
          customApiKey={aiCustomApiKey}
          onCustomApiKeyChange={setAiCustomApiKey}
          onSendMessage={(prompt) => {
            void sendAiMessage(prompt, activeAiContext);
          }}
          onClearMessages={clearAiMessages}
        />
      )}
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#080A0F] text-slate-400 text-xs">
          Memuat StocksSense...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
