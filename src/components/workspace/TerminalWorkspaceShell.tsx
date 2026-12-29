"use client";

import React, { useState, type Dispatch, type SetStateAction } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowUp, Search, X } from "lucide-react";
import type { AiArticleContext } from "@/app/api/ai/analyze/route";
import type { CloudSyncStatus } from "@/components/auth/UserDataProvider";
import type { CustomStockAiMetrics, TerminalTab } from "@/components/terminal/TerminalMainPane";
import type { TerminalWorkspacePreset } from "@/components/terminal/TerminalTopBar";
import { TerminalHoverLinkProvider } from "@/components/terminal/TerminalHoverLinkContext";
import {
  EASE_TERMINAL,
  TerminalAmbientBackdrop,
  TerminalCursorField,
} from "@/components/terminal/terminalMotion";
import type { PendingOrderExecutionToast } from "@/hooks/usePaperPendingOrderWatcher";
import { STOCKS_DATA } from "@/data/stocksData";
import type { PhysicalFeedsSnapshot } from "@/lib/corridor-trackers";
import { formatRupiah } from "@/lib/format";
import type { GlobalMarketHubSnapshot } from "@/lib/global-markets";
import type { MarketHistoryPoint, MarketProvider, MarketQuote } from "@/lib/market-data";
import type { MarketStatus } from "@/lib/market-hours";
import type { AlertRuleCondition, BuildPriceAlertOutcome } from "@/lib/price-alerts";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import { MAX_CUSTOM_WATCHLIST, type WatchlistEntryMeta, type WatchlistTargetSummary } from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import { withChunkReadySignal } from "./chunkLoadingHelpers";
import { buildLiveNewsArticleContext } from "./useTerminalAlertsAndContext";

const TerminalTopBar = dynamic(
  () => import("@/components/terminal/TerminalTopBar").then((m) => m.TerminalTopBar),
  { ssr: false }
);
const TerminalSyncBanner = dynamic(
  () => import("@/components/terminal/TerminalSyncBanner").then((m) => m.TerminalSyncBanner),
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

const MOBILE_DESK_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 34,
  mass: 0.8,
};

const DOCK_EXIT_EASE = [0.4, 0, 1, 1] as const;

const LEFT_DOCK_VARIANTS = {
  hidden: { opacity: 0, x: -16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.24, ease: EASE_TERMINAL },
  },
  exit: {
    opacity: 0,
    x: -16,
    transition: { duration: 0.22, ease: DOCK_EXIT_EASE },
  },
};

const RIGHT_DOCK_VARIANTS = {
  hidden: { opacity: 0, x: 16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.24, ease: EASE_TERMINAL },
  },
  exit: {
    opacity: 0,
    x: 16,
    transition: { duration: 0.22, ease: DOCK_EXIT_EASE },
  },
};

const MOBILE_DESK_DRAWER_VARIANTS = {
  hidden: { x: "100%", opacity: 0.92 },
  visible: { x: 0, opacity: 1 },
  exit: { x: "100%", opacity: 0.92 },
};

interface TerminalWorkspaceShellProps {
  selectedTicker: string;
  provider: MarketProvider;
  marketStatus: MarketStatus;
  isLoading: boolean;
  marketError: string | null;
  retryMarketData: () => Promise<void>;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  refreshCloudData: () => Promise<void>;
  quotes: Record<string, MarketQuote>;
  macroTickers: MarketTickerItem[];
  customWatchlist: string[];
  watchlistNotes: Record<string, WatchlistEntryMeta>;
  isWatchlistFull: boolean;
  liveNewsItems: LiveMarketNewsItem[];
  originLiveNews: LiveMarketNewsItem | null;
  setOriginLiveNews: Dispatch<SetStateAction<LiveMarketNewsItem | null>>;
  globalMarkets: {
    hubs: GlobalMarketHubSnapshot[];
    isFallback: boolean;
    isLoading: boolean;
    refresh: () => void;
  };
  corridorSnapshot: PhysicalFeedsSnapshot;
  preferBeiOverviewTab: boolean;
  isGlobalDeckOpen: boolean;
  toggleGlobalDeck: () => void;
  scrollToResearchWorkstation: () => void;
  scrollToGlobalDeck: () => void;
  workspacePreset: TerminalWorkspacePreset;
  onSelectWorkspacePreset: (preset: TerminalWorkspacePreset) => void;
  isCommandSearchOpen: boolean;
  setIsCommandSearchOpen: Dispatch<SetStateAction<boolean>>;
  isWatchlistCollapsed: boolean;
  setIsWatchlistCollapsed: Dispatch<SetStateAction<boolean>>;
  isQuickRailOpen: boolean;
  setIsQuickRailOpen: Dispatch<SetStateAction<boolean>>;
  isMobileDeskDrawerOpen: boolean;
  setIsMobileDeskDrawerOpen: Dispatch<SetStateAction<boolean>>;
  isXlDesktop: boolean;
  isAiModalOpen: boolean;
  setIsAiModalOpen: Dispatch<SetStateAction<boolean>>;
  activeHistoryState: { ticker: string; points: MarketHistoryPoint[] };
  onActiveHistoryChange: (ticker: string, points: MarketHistoryPoint[]) => void;
  quickRailStockMeta: {
    price: number;
    changePercent: number;
    dividendYield: number;
    companyName: string;
    targetMeanPrice?: number;
  };
  watchlistBuySummary: WatchlistTargetSummary;
  ihsgChangePercent?: number;
  timeMachineToDeskSetup: TimeMachineTradeSetup | null;
  setTimeMachineToDeskSetup: Dispatch<SetStateAction<TimeMachineTradeSetup | null>>;
  deskToTimeMachineSetup: TimeMachineTradeSetup | null;
  setDeskToTimeMachineSetup: Dispatch<SetStateAction<TimeMachineTradeSetup | null>>;
  terminalTabJump: { tab: TerminalTab; seq: number } | null;
  setTerminalTabJump: Dispatch<SetStateAction<{ tab: TerminalTab; seq: number } | null>>;
  pendingOrderToast: PendingOrderExecutionToast | null;
  dismissPendingOrderToast: () => void;
  onSelectTicker: (ticker: string) => void;
  onToggleWatchlist: (ticker: string) => void;
  onAddToWatchlist: (ticker: string) => void;
  onSaveWatchlistMeta: (ticker: string, meta: WatchlistEntryMeta | null) => void;
  onAddPriceAlertRule: (params: {
    ticker: string;
    condition: AlertRuleCondition;
    rawThreshold: number;
    note?: string;
  }) => BuildPriceAlertOutcome;
  onBackToLiveNews: () => void;
  onSwitchToNews: () => void;
  onOpenCanvas: (boardId?: string) => void;
  onAskAiGlobalHub: (hub: GlobalMarketHubSnapshot) => void;
  onRunAiAnalysis: (
    prompt: string,
    overrideArticle?: AiArticleContext,
    overrideAllocationSummary?: string
  ) => void;
  setActiveLiveNewsForAi: Dispatch<SetStateAction<LiveMarketNewsItem | null>>;
  setAllocationAiSummary: Dispatch<SetStateAction<string | null>>;
  onCustomAiMetrics: (metrics: CustomStockAiMetrics | null) => void;
}

export const TerminalWorkspaceShell: React.FC<TerminalWorkspaceShellProps> = ({
  selectedTicker,
  provider,
  marketStatus,
  isLoading,
  marketError,
  retryMarketData,
  syncStatus,
  syncError,
  refreshCloudData,
  quotes,
  macroTickers,
  customWatchlist,
  watchlistNotes,
  isWatchlistFull,
  liveNewsItems,
  originLiveNews,
  setOriginLiveNews,
  globalMarkets,
  corridorSnapshot,
  preferBeiOverviewTab,
  isGlobalDeckOpen,
  toggleGlobalDeck,
  scrollToResearchWorkstation,
  scrollToGlobalDeck,
  workspacePreset,
  onSelectWorkspacePreset,
  isCommandSearchOpen,
  setIsCommandSearchOpen,
  isWatchlistCollapsed,
  setIsWatchlistCollapsed,
  isQuickRailOpen,
  setIsQuickRailOpen,
  isMobileDeskDrawerOpen,
  setIsMobileDeskDrawerOpen,
  isXlDesktop,
  isAiModalOpen,
  setIsAiModalOpen,
  activeHistoryState,
  onActiveHistoryChange,
  quickRailStockMeta,
  watchlistBuySummary,
  ihsgChangePercent,
  timeMachineToDeskSetup,
  setTimeMachineToDeskSetup,
  deskToTimeMachineSetup,
  setDeskToTimeMachineSetup,
  terminalTabJump,
  setTerminalTabJump,
  pendingOrderToast,
  dismissPendingOrderToast,
  onSelectTicker,
  onToggleWatchlist,
  onAddToWatchlist,
  onSaveWatchlistMeta,
  onAddPriceAlertRule,
  onBackToLiveNews,
  onSwitchToNews,
  onOpenCanvas,
  onAskAiGlobalHub,
  onRunAiAnalysis,
  setActiveLiveNewsForAi,
  setAllocationAiSummary,
  onCustomAiMetrics,
}) => {
  const [hasOpenedCommandSearch, setHasOpenedCommandSearch] = useState(isCommandSearchOpen);
  if (isCommandSearchOpen && !hasOpenedCommandSearch) {
    setHasOpenedCommandSearch(true);
  }

  return (
    <MotionConfig reducedMotion="user">
      <TerminalHoverLinkProvider>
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
          onSelectWorkspacePreset={onSelectWorkspacePreset}
          onOpenCommandSearch={() => setIsCommandSearchOpen(true)}
          selectedTicker={selectedTicker}
          marketStatus={marketStatus}
        />

        <TerminalSyncBanner
          syncError={syncError}
          marketError={marketError}
          isRetryingMarket={isLoading}
          isRetryingCloud={syncStatus === "loading"}
          onRetryCloud={() => void refreshCloudData()}
          onRetryMarket={() => void retryMarketData()}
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
                liveNewsItems={liveNewsItems}
                corridorSnapshot={corridorSnapshot}
                onSelectBeiStock={onSelectTicker}
                onAskAiGlobalHub={onAskAiGlobalHub}
                onJumpToResearch={scrollToResearchWorkstation}
                onSwitchToNews={onSwitchToNews}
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
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[var(--term-surface)] hover:bg-[var(--term-hover)] border border-[var(--term-border)] text-slate-400 hover:text-[var(--term-teal-bright)] transition text-[10.5px]"
              >
                <ArrowUp className="w-3 h-3" aria-hidden="true" />
                <span>Kembali ke Globe 3D</span>
              </button>
            </div>
          )}

          <div className="flex-1 min-w-0 w-full flex flex-col lg:flex-row gap-1 items-start">
            {/* Kolom Kiri: Watchlist + LeftIntelligenceDock */}
            <AnimatePresence initial={false}>
              {!isWatchlistCollapsed && (
                <motion.div
                  key="terminal-watchlist-col"
                  id="terminal-watchlist-section"
                  variants={LEFT_DOCK_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="order-2 lg:order-1 w-full lg:w-[276px] shrink-0 flex flex-col gap-1"
                >
                  <div className="w-full h-[480px] lg:h-[510px]">
                    <TerminalWatchlist
                      selectedTicker={selectedTicker}
                      onSelectTicker={onSelectTicker}
                      quotes={quotes}
                      provider={provider}
                      customWatchlist={customWatchlist}
                      watchlistNotes={watchlistNotes}
                      onToggleWatchlist={onToggleWatchlist}
                      onAddToWatchlist={onAddToWatchlist}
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
                      onSaveWatchlistMeta(t, {
                        ...(existing || {}),
                        targetBuyPrice: price,
                      });
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Kolom Utama: Grafik + Health Ribbon + Panel Tab Analisis */}
            <div
              id="terminal-chart-section"
              className="order-1 lg:order-2 scroll-mt-16 flex-1 min-w-0 w-full lg:min-h-[760px]"
            >
              <div className="lg:hidden mb-1.5">
                <button
                  type="button"
                  onClick={() => setIsCommandSearchOpen(true)}
                  className="w-full min-h-[42px] px-3 py-2 bg-[var(--term-surface)] hover:bg-[var(--term-hover)] border border-[var(--term-border)] rounded-lg text-xs font-sans text-slate-300 hover:text-white flex items-center justify-between transition"
                >
                  <div className="flex items-center space-x-2">
                    <Search className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" />
                    <span className="text-slate-400">Saham aktif:</span>
                    <span className="font-mono text-white font-bold text-sm">{selectedTicker}</span>
                  </div>
                  <span className="text-[var(--term-teal-bright)] font-medium text-[11px]">
                    Cari &amp; ganti saham →
                  </span>
                </button>
              </div>

              <TerminalMainPane
                selectedTicker={selectedTicker}
                originLiveNews={originLiveNews}
                liveNewsItems={liveNewsItems}
                onSelectTicker={onSelectTicker}
                onBackToLiveNews={onBackToLiveNews}
                onCloseOriginPanel={() => setOriginLiveNews(null)}
                onAskAiStock={(t) => {
                  setActiveLiveNewsForAi(null);
                  setAllocationAiSummary(null);
                  const p = quotes[t]?.price ?? STOCKS_DATA.find((s) => s.ticker === t)?.currentPrice ?? 0;
                  onRunAiAnalysis(
                    `Evaluasi valuasi, kekuatan, dan risiko saham ${t} pada harga ${formatRupiah(p)}.`
                  );
                }}
                onAskAiTerminalNews={(item) => {
                  setActiveLiveNewsForAi(null);
                  setAllocationAiSummary(null);
                  onRunAiAnalysis(
                    `Bedah dampak berita "${item.title}" terhadap prospek & valuasi saham ${selectedTicker}.`,
                    buildLiveNewsArticleContext(item)
                  );
                }}
                onAskAiCompare={(tickers) => {
                  setActiveLiveNewsForAi(null);
                  setAllocationAiSummary(null);
                  onRunAiAnalysis(
                    `Bandingkan saham ${tickers.join(" vs ")} dari sisi valuasi P/E, PBV, Dividend Yield, ROE, DER, dan prospek risikonya.`
                  );
                }}
                onAskAiAllocation={(summaryText) => {
                  setActiveLiveNewsForAi(null);
                  setAllocationAiSummary(summaryText);
                  onRunAiAnalysis(
                    "Evaluasi rencana alokasi portofolio Watchlist ini dari sisi keseimbangan sektor, valuasi P/E-PBV, potensi dividen, dan risiko konsentrasinya.",
                    undefined,
                    summaryText
                  );
                }}
                onCustomAiMetrics={onCustomAiMetrics}
                onActiveHistoryChange={onActiveHistoryChange}
                isInWatchlist={customWatchlist.includes(selectedTicker)}
                isWatchlistFull={isWatchlistFull}
                onToggleWatchlist={onToggleWatchlist}
                quote={quotes[selectedTicker]}
                allQuotes={quotes}
                customWatchlist={customWatchlist}
                watchlistNotes={watchlistNotes}
                onSaveWatchlistMeta={onSaveWatchlistMeta}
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
                onOpenCanvas={onOpenCanvas}
              />
            </div>

            {/* Kolom Kanan: Quick Research Rail + RightTradingDeskDock */}
            <AnimatePresence initial={false}>
              {isXlDesktop && isQuickRailOpen && !isAiModalOpen && (
                <motion.div
                  key="terminal-right-dock-col"
                  variants={RIGHT_DOCK_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="hidden xl:flex lg:order-3 flex-col gap-1 w-[264px] shrink-0"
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
                    liveNewsItems={liveNewsItems}
                    onSaveWatchlistMeta={onSaveWatchlistMeta}
                    onQuickAddAlert={onAddPriceAlertRule}
                    onSelectTicker={onSelectTicker}
                    onClose={() => setIsQuickRailOpen(false)}
                  />
                  <RightTradingDeskDock
                    ticker={selectedTicker}
                    currentPrice={quickRailStockMeta.price}
                    fairValuePrice={quickRailStockMeta.targetMeanPrice}
                    quotes={quotes}
                    liveNewsItems={liveNewsItems}
                    onSelectTicker={onSelectTicker}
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
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </div>

      {/* Headless Pending Order Execution Toast */}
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

      {/* Slide-Over Trading Desk & Lot Drawer untuk layar <1280px */}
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
                  className="h-8 w-8 rounded-[4px] border border-[var(--term-border)] bg-[var(--term-surface)] hover:bg-[var(--term-hover)] text-slate-300 hover:text-white flex items-center justify-center transition"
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
                  liveNewsItems={liveNewsItems}
                  onSaveWatchlistMeta={onSaveWatchlistMeta}
                  onQuickAddAlert={onAddPriceAlertRule}
                  onSelectTicker={(t) => {
                    onSelectTicker(t);
                    setIsMobileDeskDrawerOpen(false);
                  }}
                  onClose={() => setIsMobileDeskDrawerOpen(false)}
                />
                <RightTradingDeskDock
                  ticker={selectedTicker}
                  currentPrice={quickRailStockMeta.price}
                  fairValuePrice={quickRailStockMeta.targetMeanPrice}
                  quotes={quotes}
                  liveNewsItems={liveNewsItems}
                  onSelectTicker={(t) => {
                    onSelectTicker(t);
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

      {/* Persistent Bottom Utility Dock */}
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

      {/* Global Command-Palette Stock Search (⌘K / S) — kept mounted after first open so exit animation runs */}
      {(hasOpenedCommandSearch || isCommandSearchOpen) && (
        <TerminalCommandSearch
          isOpen={isCommandSearchOpen}
          onClose={() => setIsCommandSearchOpen(false)}
          selectedTicker={selectedTicker}
          onSelectTicker={onSelectTicker}
          quotes={quotes}
          provider={provider}
          customWatchlist={customWatchlist}
          isWatchlistFull={isWatchlistFull}
          onToggleWatchlist={onToggleWatchlist}
        />
      )}
      </TerminalHoverLinkProvider>
    </MotionConfig>
  );
};
