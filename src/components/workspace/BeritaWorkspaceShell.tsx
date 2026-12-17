"use client";

import React, { useMemo, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";
import dynamic from "next/dynamic";
import { MotionConfig } from "framer-motion";
import type { AiArticleContext } from "@/app/api/ai/analyze/route";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import type { NewsChapterJumpRequest } from "@/components/news/NewsWorldScrollytelling";
import type { PhysicalFeedsSnapshot } from "@/lib/corridor-trackers";
import {
  buildGlobalNewsChaptersAndPins,
  type GlobalNewsChapterData,
  type GlobalNewsItem,
} from "@/lib/global-news";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { LiveMarketBrief } from "@/lib/news-brief";
import { buildPersonalDeskHeroData, type PersonalDeskHeroData } from "@/lib/personal-desk";
import { evaluatePriceAlerts } from "@/lib/price-alerts";
import type { WatchlistEntryMeta } from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import { withChunkReadySignal } from "./chunkLoadingHelpers";
import { buildLiveNewsArticleContext } from "./useTerminalAlertsAndContext";

const emptySubscribe = () => () => {};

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

interface BeritaWorkspaceShellProps {
  provider: MarketProvider;
  quotes: Record<string, MarketQuote>;
  macroTickers: MarketTickerItem[];
  isMacroFallback: boolean;
  isMacroLoading: boolean;
  corridorSnapshot: PhysicalFeedsSnapshot;
  globalNews: {
    items: GlobalNewsItem[];
    isLoading: boolean;
    isFallback: boolean;
    updatedAtWib: string;
    refresh: () => void;
  };
  liveNews: {
    items: LiveMarketNewsItem[];
    isLoading: boolean;
    updatedAtWib: string;
    refresh: () => void;
    aiBrief: LiveMarketBrief | null;
    aiBriefNotice: string | null;
    isAiBriefLoading: boolean;
    requestAiBrief: (
      items: LiveMarketNewsItem[],
      macroTickers: MarketTickerItem[],
      customApiKey?: string
    ) => Promise<void>;
  };
  customWatchlist: string[];
  watchlistNotes: Record<string, WatchlistEntryMeta>;
  aiCustomApiKey: string;
  isAiModalOpen: boolean;
  newsChapterJump: NewsChapterJumpRequest | null;
  onSelectTicker: (ticker: string) => void;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  onAskAiGlobalNews: (item: GlobalNewsItem, chapter: GlobalNewsChapterData) => void;
  onJumpToEditorial: () => void;
  onBackToGlobe: () => void;
  onOpenTerminalWatchlist: () => void;
  onOpenCanvasBoard?: (boardId: string) => void;
  onBuildThesisBoardFromNews: (story: LiveMarketNewsItem) => void;
  setActiveLiveNewsForAi: Dispatch<SetStateAction<LiveMarketNewsItem | null>>;
  setAllocationAiSummary: Dispatch<SetStateAction<string | null>>;
  onRunAiAnalysis: (
    prompt: string,
    overrideArticle?: AiArticleContext,
    overrideAllocationSummary?: string
  ) => void;
}

export const BeritaWorkspaceShell: React.FC<BeritaWorkspaceShellProps> = ({
  provider,
  quotes,
  macroTickers,
  isMacroFallback,
  isMacroLoading,
  corridorSnapshot,
  globalNews,
  liveNews,
  customWatchlist,
  watchlistNotes,
  aiCustomApiKey,
  isAiModalOpen,
  newsChapterJump,
  onSelectTicker,
  onSelectStockFromNews,
  onAskAiGlobalNews,
  onJumpToEditorial,
  onBackToGlobe,
  onOpenTerminalWatchlist,
  onOpenCanvasBoard,
  onBuildThesisBoardFromNews,
  setActiveLiveNewsForAi,
  setAllocationAiSummary,
  onRunAiAnalysis,
}) => {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const {
    user,
    isAuthenticated,
    syncStatus,
    paperPortfolio,
    canvasWorkspace,
    priceAlerts,
  } = useUserCloudData();

  const globalChapters = useMemo(
    () => buildGlobalNewsChaptersAndPins(globalNews.items, liveNews.items).chapters,
    [globalNews.items, liveNews.items]
  );

  const triggeredAlertCount = useMemo(
    () => evaluatePriceAlerts(priceAlerts, quotes, provider).triggered.length,
    [priceAlerts, quotes, provider]
  );

  const personalDesk: PersonalDeskHeroData | null = useMemo(() => {
    if (!isHydrated || !isAuthenticated || !user) return null;
    return buildPersonalDeskHeroData({
      userName: user.name,
      isCloudLoading: syncStatus === "loading",
      customWatchlist,
      watchlistNotes,
      quotes,
      provider,
      macroTickers,
      chapters: globalChapters,
      domesticItems: liveNews.items,
      corridorSnapshot,
      paperPortfolio,
      canvasWorkspace,
      triggeredAlertCount,
    });
  }, [
    isHydrated,
    isAuthenticated,
    user,
    syncStatus,
    customWatchlist,
    watchlistNotes,
    quotes,
    provider,
    macroTickers,
    globalChapters,
    liveNews.items,
    corridorSnapshot,
    paperPortfolio,
    canvasWorkspace,
    triggeredAlertCount,
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <EditorialCursorField />
      <div className="w-full">
        <NewsWorldScrollytelling
          globalItems={globalNews.items}
          domesticItems={liveNews.items}
          macroTickers={macroTickers}
          corridorSnapshot={corridorSnapshot}
          isLoading={globalNews.isLoading}
          isFallback={globalNews.isFallback}
          updatedAtWib={globalNews.updatedAtWib || liveNews.updatedAtWib}
          onRefresh={globalNews.refresh}
          onSelectBeiStock={onSelectTicker}
          onAskAiGlobalNews={onAskAiGlobalNews}
          onJumpToEditorial={onJumpToEditorial}
          jumpRequest={newsChapterJump}
          personalDesk={personalDesk}
          onOpenCanvasBoard={onOpenCanvasBoard}
          onOpenTerminalWatchlist={onOpenTerminalWatchlist}
        />

        <EditorialPaperCurtain onBackToGlobe={onBackToGlobe}>
          <NewsView
            provider={provider}
            quotes={quotes}
            macroTickers={macroTickers}
            isMacroFallback={isMacroFallback}
            isMacroLoading={isMacroLoading}
            liveNewsItems={liveNews.items}
            isLiveNewsLoading={liveNews.isLoading}
            liveNewsUpdatedAtWib={liveNews.updatedAtWib}
            onRefreshLiveNews={liveNews.refresh}
            watchlistTickers={customWatchlist}
            watchlistNotes={watchlistNotes}
            onOpenTerminalWatchlist={onOpenTerminalWatchlist}
            onOpenCanvasBoard={onOpenCanvasBoard}
            aiMarketBrief={liveNews.aiBrief}
            aiBriefNotice={liveNews.aiBriefNotice}
            isAiBriefLoading={liveNews.isAiBriefLoading}
            onRequestAiBrief={(items, tickers) => {
              void liveNews.requestAiBrief(items, tickers, aiCustomApiKey);
            }}
            onSelectStockFromNews={onSelectStockFromNews}
            onBuildThesisBoardFromNews={onBuildThesisBoardFromNews}
            onAskAiLiveNews={(item) => {
              setAllocationAiSummary(null);
              setActiveLiveNewsForAi(item);
              onRunAiAnalysis(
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
  );
};
