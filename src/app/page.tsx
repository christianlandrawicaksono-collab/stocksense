"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { AiArticleContext, AiMarketContext } from "@/app/api/ai/analyze/route";
import { GuestSyncBanner } from "@/components/auth/GuestSyncBanner";
import { PostLoginTransitionOverlay } from "@/components/auth/PostLoginTransitionOverlay";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { MarketTicker } from "@/components/layout/MarketTicker";
import { Navbar } from "@/components/layout/Navbar";
import { SmartTransitionCurtain } from "@/components/layout/SmartTransitionCurtain";
import { WorkspaceErrorBoundary } from "@/components/layout/WorkspaceErrorBoundary";
import type { NewsChapterJumpRequest } from "@/components/news/NewsWorldScrollytelling";
import type { CustomStockAiMetrics, TerminalTab } from "@/components/terminal/TerminalMainPane";
import type { TerminalWorkspacePreset } from "@/components/terminal/TerminalTopBar";
import { BeritaWorkspaceShell } from "@/components/workspace/BeritaWorkspaceShell";
import { withChunkReadySignal } from "@/components/workspace/chunkLoadingHelpers";
import { TerminalWorkspaceShell } from "@/components/workspace/TerminalWorkspaceShell";
import {
  useTerminalAlertsAndContext,
  useWorkspaceViewportFlags,
} from "@/components/workspace/useTerminalAlertsAndContext";
import { useWorkspaceNavigation } from "@/components/workspace/useWorkspaceNavigation";
import { useAiChat } from "@/hooks/useAiChat";
import { useCorridors } from "@/hooks/useCorridors";
import { useGlobalMarkets } from "@/hooks/useGlobalMarkets";
import { useGlobalNews } from "@/hooks/useGlobalNews";
import { useLiveNews } from "@/hooks/useLiveNews";
import { useMarketData } from "@/hooks/useMarketData";
import { usePaperPendingOrderWatcher } from "@/hooks/usePaperPendingOrderWatcher";
import { resolveWorkspaceDeepLink } from "@/lib/auth-ui";
import { formatPersen } from "@/lib/format";
import {
  formatGlobalCurrency,
  formatGlobalIndexValue,
  type GlobalMarketHubSnapshot,
} from "@/lib/global-markets";
import {
  mapMacroSymbolToNewsChapter,
  type GlobalNewsChapterData,
  type GlobalNewsItem,
} from "@/lib/global-news";
import type { MarketHistoryPoint } from "@/lib/market-data";
import {
  getCanvasThemeServerSnapshot,
  readCanvasThemeSnapshot,
  subscribeCanvasStorage,
} from "@/lib/research-canvas";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import { MAX_CUSTOM_WATCHLIST, type WatchlistEntryMeta } from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";

function CanvasChunkFallback() {
  const storedCanvasTheme = useSyncExternalStore(
    subscribeCanvasStorage,
    readCanvasThemeSnapshot,
    getCanvasThemeServerSnapshot
  );
  const isObsidian = storedCanvasTheme === "obsidian";
  return (
    <div
      className={`canvas-chunk-fallback w-full h-[calc(100vh-56px)] min-h-[600px] flex items-center justify-center text-xs font-mono ${
        isObsidian
          ? "bg-[#090C12] text-slate-400"
          : "bg-[#F2EFE7] text-[#5C564C]"
      }`}
    >
      Menyiapkan Canvas Investigasi...
    </div>
  );
}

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
  () => <CanvasChunkFallback />
);

function HomeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const {
    mode: currentMode,
    ticker: selectedTicker,
    boardId: requestedBoardId,
    preferBeiOverviewTab,
  } = useMemo(() => resolveWorkspaceDeepLink(searchParams), [searchParams]);

  const { isMobileViewport, isXlDesktop, isHydrated } = useWorkspaceViewportFlags();

  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [globalDeckPref, setGlobalDeckPref] = useState<boolean | null>(null);
  const isGlobalDeckOpen = globalDeckPref ?? !isMobileViewport;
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
    syncStatus,
    syncError,
    refreshCloudData,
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

  const {
    quotes,
    macroTickers,
    isMacroFallback,
    isLoading,
    provider,
    marketStatus,
    marketError,
    retry: retryMarketData,
  } = useMarketData(trackedTickers);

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

  const {
    watchlistBuySummary,
    evaluatedPriceAlerts,
    alertSummary,
    browserAlertsEnabled,
    handleToggleBrowserAlerts,
    ihsgChangePercent,
    quickRailStockMeta,
    activeAiContext,
  } = useTerminalAlertsAndContext({
    currentMode,
    provider,
    selectedTicker,
    quotes,
    macroTickers,
    customWatchlist,
    watchlistNotes,
    paperPendingOrders,
    priceAlerts,
    liveNewsItems: liveNews.items,
    pendingOrderToast,
    customAiMetrics,
    allocationAiSummary,
    activeLiveNewsForAi,
    originLiveNews,
  });

  const {
    toggleGlobalDeck,
    handleCanvasBoardChange,
    handleOpenCanvasBoard,
    handleModeChange,
    scrollToResearchWorkstation,
    scrollToGlobalDeck,
    scrollToEditorialPaper,
    scrollToNewsWorldHero,
    handleSelectStockFromNews,
    handleSelectTicker,
    handleBackToLiveNews,
  } = useWorkspaceNavigation({
    pathname,
    searchParams,
    router,
    currentMode,
    selectedTicker,
    requestedBoardId,
    isGlobalDeckOpen,
    setGlobalDeckPref,
    isCommandSearchOpen,
    setIsCommandSearchOpen,
    isWatchlistCollapsed,
    setIsWatchlistCollapsed,
    isQuickRailOpen,
    setIsQuickRailOpen,
    isMobileDeskDrawerOpen,
    setIsMobileDeskDrawerOpen,
    isXlDesktop,
    isMobileViewport,
    setIsAiModalOpen,
    setOriginLiveNews,
  });

  const runAiAnalysis = useCallback(
    (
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
    },
    [activeAiContext, sendAiMessage]
  );

  const handleAskAiGlobalHub = useCallback(
    (hub: GlobalMarketHubSnapshot) => {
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
    },
    [runAiAnalysis]
  );

  const handleAskAiGlobalNews = useCallback(
    (item: GlobalNewsItem, chapter: GlobalNewsChapterData) => {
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
    },
    [runAiAnalysis]
  );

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

  const handleSaveWatchlistMeta = useCallback(
    (ticker: string, meta: WatchlistEntryMeta | null) => {
      saveWatchlistMeta(ticker, meta);
    },
    [saveWatchlistMeta]
  );

  const isLight =
    currentMode === "berita" || (currentMode === "canvas" && canvasTheme === "warm");

  useEffect(() => {
    const root = document.documentElement;
    if (currentMode === "canvas" && canvasTheme === "obsidian") {
      root.dataset.canvasTheme = "obsidian";
    } else {
      delete root.dataset.canvasTheme;
    }
    return () => {
      delete root.dataset.canvasTheme;
    };
  }, [currentMode, canvasTheme]);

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

  return (
    <div
      className={`canvas-page-shell min-h-screen flex flex-col font-sans transition-[colors,padding] duration-200 ${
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

      {/* 2. Orbital Velocity Telemetry Ribbon (disembunyikan di Mode Canvas) */}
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

      {/* 3. Header navigasi permanen */}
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

      <GuestSyncBanner isLight={isLight} />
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
          <WorkspaceErrorBoundary
            label="Kanvas Riset"
            theme={isLight ? "light" : "dark"}
            resetKey={`${currentMode}-${canvasTheme}`}
          >
            <ResearchCanvasWorkspace
              provider={provider}
              quotes={quotes}
              liveNewsItems={liveNews.items}
              macroTickers={macroTickers}
              requestedBoardId={requestedBoardId}
              onActiveBoardChange={handleCanvasBoardChange}
              onOpenTickerInTerminal={handleSelectTicker}
            />
          </WorkspaceErrorBoundary>
        ) : currentMode === "terminal" ? (
          <WorkspaceErrorBoundary
            label="Terminal Saham BEI"
            theme="dark"
            resetKey={selectedTicker}
          >
            <TerminalWorkspaceShell
              selectedTicker={selectedTicker}
              provider={provider}
              marketStatus={marketStatus}
              isLoading={isLoading}
              marketError={marketError}
              retryMarketData={retryMarketData}
              syncStatus={syncStatus}
              syncError={syncError}
              refreshCloudData={refreshCloudData}
              quotes={quotes}
              macroTickers={macroTickers}
              customWatchlist={customWatchlist}
              watchlistNotes={watchlistNotes}
              isWatchlistFull={isWatchlistFull}
              liveNewsItems={liveNews.items}
              originLiveNews={originLiveNews}
              setOriginLiveNews={setOriginLiveNews}
              globalMarkets={globalMarkets}
              corridorSnapshot={physicalCorridors.snapshot}
              preferBeiOverviewTab={preferBeiOverviewTab}
              isGlobalDeckOpen={isGlobalDeckOpen}
              toggleGlobalDeck={toggleGlobalDeck}
              scrollToResearchWorkstation={scrollToResearchWorkstation}
              scrollToGlobalDeck={scrollToGlobalDeck}
              workspacePreset={workspacePreset}
              onSelectWorkspacePreset={handleSelectWorkspacePreset}
              isCommandSearchOpen={isCommandSearchOpen}
              setIsCommandSearchOpen={setIsCommandSearchOpen}
              isWatchlistCollapsed={isWatchlistCollapsed}
              setIsWatchlistCollapsed={setIsWatchlistCollapsed}
              isQuickRailOpen={isQuickRailOpen}
              setIsQuickRailOpen={setIsQuickRailOpen}
              isMobileDeskDrawerOpen={isMobileDeskDrawerOpen}
              setIsMobileDeskDrawerOpen={setIsMobileDeskDrawerOpen}
              isXlDesktop={isXlDesktop}
              isAiModalOpen={isAiModalOpen}
              setIsAiModalOpen={setIsAiModalOpen}
              activeHistoryState={activeHistoryState}
              onActiveHistoryChange={handleActiveHistoryChange}
              quickRailStockMeta={quickRailStockMeta}
              watchlistBuySummary={watchlistBuySummary}
              ihsgChangePercent={ihsgChangePercent}
              timeMachineToDeskSetup={timeMachineToDeskSetup}
              setTimeMachineToDeskSetup={setTimeMachineToDeskSetup}
              deskToTimeMachineSetup={deskToTimeMachineSetup}
              setDeskToTimeMachineSetup={setDeskToTimeMachineSetup}
              terminalTabJump={terminalTabJump}
              setTerminalTabJump={setTerminalTabJump}
              pendingOrderToast={pendingOrderToast}
              dismissPendingOrderToast={dismissPendingOrderToast}
              onSelectTicker={handleSelectTicker}
              onToggleWatchlist={toggleWatchlist}
              onAddToWatchlist={addToWatchlist}
              onSaveWatchlistMeta={handleSaveWatchlistMeta}
              onAddPriceAlertRule={addPriceAlertRule}
              onBackToLiveNews={handleBackToLiveNews}
              onSwitchToNews={() => handleModeChange("berita")}
              onOpenCanvas={handleOpenCanvasBoard}
              onAskAiGlobalHub={handleAskAiGlobalHub}
              onRunAiAnalysis={runAiAnalysis}
              setActiveLiveNewsForAi={setActiveLiveNewsForAi}
              setAllocationAiSummary={setAllocationAiSummary}
              onCustomAiMetrics={setCustomAiMetrics}
            />
          </WorkspaceErrorBoundary>
        ) : (
          <WorkspaceErrorBoundary label="Berita Global & Atlas" theme="light">
            <BeritaWorkspaceShell
              provider={provider}
              quotes={quotes}
              macroTickers={macroTickers}
              isMacroFallback={isMacroFallback}
              isMacroLoading={isLoading}
              corridorSnapshot={physicalCorridors.snapshot}
              globalNews={globalNews}
              liveNews={liveNews}
              customWatchlist={customWatchlist}
              watchlistNotes={watchlistNotes}
              aiCustomApiKey={aiCustomApiKey}
              isAiModalOpen={isAiModalOpen}
              newsChapterJump={newsChapterJump}
              onSelectTicker={handleSelectTicker}
              onSelectStockFromNews={handleSelectStockFromNews}
              onAskAiGlobalNews={handleAskAiGlobalNews}
              onJumpToEditorial={scrollToEditorialPaper}
              onBackToGlobe={scrollToNewsWorldHero}
              onOpenTerminalWatchlist={() => handleModeChange("terminal")}
              onOpenCanvasBoard={(boardId) => handleOpenCanvasBoard(boardId)}
              onBuildThesisBoardFromNews={(story) => {
                const res = buildThesisBoardFromNews(story, quotes, macroTickers);
                if (res.created) {
                  handleModeChange("canvas");
                }
              }}
              setActiveLiveNewsForAi={setActiveLiveNewsForAi}
              setAllocationAiSummary={setAllocationAiSummary}
              onRunAiAnalysis={runAiAnalysis}
            />
          </WorkspaceErrorBoundary>
        )}
      </main>

      {/* 5. Footer Bersih yang Menyesuaikan Tema (disembunyikan di Mode Canvas agar full-viewport) */}
      {currentMode !== "canvas" && (
        <footer
          className={`relative z-10 border-t py-4 text-xs font-sans transition-colors ${
            isLight
              ? "border-[#E5E5DC] bg-[#F3F3ED] text-[#6A7078]"
              : "border-white/[0.07] bg-[#080A0F] text-slate-400 pb-16 sm:pb-14"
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
