"use client";

import React, {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useDeferredValue,
  useRef,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import { getCatalystsLedger, getQuotes, MarketProvider, type MarketQuote } from "@/lib/market-data";
import { getJakartaDateKey } from "@/lib/format";
import {
  getIllustrativeCatalystFixtures,
  type IdxCatalystEvent,
} from "@/lib/catalyst-ledger";
import {
  buildMorningIdxDigest,
  buildWatchlistCatalystGroups,
} from "@/lib/morning-brief";
import {
  allocateEditorialBuckets,
  buildLiveMarketBrief,
  buildMarketQaInsights,
  computeNewsCategoryCounts,
  computeNewsPublisherCounts,
  countTodayNewsItems,
  filterLiveNewsItems,
  type LiveMarketBrief,
  type NewsPublisherGroup,
  type NewsTimeRange,
} from "@/lib/news-brief";
import {
  DEFAULT_NEWS_FILTERS,
  hasNonDefaultNewsFilters,
  persistNewsFiltersToBrowser,
  readInitialPersistedNewsFilters,
  type PersistedNewsFilters,
} from "@/lib/news-filters";
import { resolveBookmarkedNewsPool } from "@/lib/news-bookmarks";
import type { WatchlistEntryMeta } from "@/lib/watchlist";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { MarketTicker } from "@/components/layout/MarketTicker";
import {
  Search,
  RotateCcw,
  X,
  ArrowUp,
  Image as ImageIcon,
} from "lucide-react";
import {
  CountUpNumber,
  EASE_PREMIUM,
  EditorialReveal,
  MagneticButton,
  NewsScrollProgressBar,
} from "./newsMotion";
import { NewsAmbientBackground } from "./NewsAmbientBackground";
import { MarketBriefPanel } from "./MarketBriefPanel";
import { MarketQaAccordion } from "./MarketQaAccordion";
import { WireHoverPreview } from "./WireHoverPreview";
import { NewsFloatingDock } from "./NewsFloatingDock";
import { NewsReaderDrawer } from "./NewsReaderDrawer";
import { NewsVideoDesk } from "./NewsVideoDesk";
import { WatchlistCatalystDigest } from "./WatchlistCatalystDigest";
import {
  BroadsheetNewsSkeleton,
  EditorialGridCard,
  EditorialOverlayFeature,
  EditorialStackedItem,
  EditorialWireRow,
  LeadBroadsheetHero,
  NewsQuotesContext,
} from "./NewsEditorialCards";
import {
  NewsFilterBar,
  type NewsFilterCategory,
  type NewsFilterSentiment,
} from "./NewsFilterBar";

const INITIAL_WIRE_VISIBLE_COUNT = 12;

interface NewsViewProps {
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  onAskAiLiveNews?: (item: LiveMarketNewsItem) => void;
  onBuildThesisBoardFromNews?: (item: LiveMarketNewsItem) => void;
  provider?: MarketProvider;
  quotes?: Record<string, MarketQuote>;
  macroTickers?: MarketTickerItem[];
  isMacroFallback?: boolean;
  isMacroLoading?: boolean;
  liveNewsItems?: LiveMarketNewsItem[];
  isLiveNewsLoading?: boolean;
  liveNewsUpdatedAtWib?: string;
  onRefreshLiveNews?: () => void;
  watchlistTickers?: string[];
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  onOpenTerminalWatchlist?: () => void;
  onOpenCanvasBoard?: (boardId: string) => void;
  aiMarketBrief?: LiveMarketBrief | null;
  aiBriefNotice?: string | null;
  isAiBriefLoading?: boolean;
  onRequestAiBrief?: (items: LiveMarketNewsItem[], macroTickers: MarketTickerItem[]) => void;
  isAiModalOpen?: boolean;
  hideEmbeddedTicker?: boolean;
}

export const NewsView: React.FC<NewsViewProps> = ({
  onSelectStockFromNews,
  onAskAiLiveNews,
  onBuildThesisBoardFromNews,
  provider = "illustrative",
  quotes,
  macroTickers = [],
  isMacroFallback = false,
  isMacroLoading = false,
  liveNewsItems = [],
  isLiveNewsLoading = false,
  liveNewsUpdatedAtWib = "",
  onRefreshLiveNews,
  watchlistTickers = [],
  watchlistNotes: propWatchlistNotes,
  onOpenTerminalWatchlist,
  onOpenCanvasBoard,
  aiMarketBrief = null,
  aiBriefNotice = null,
  isAiBriefLoading = false,
  onRequestAiBrief,
  isAiModalOpen = false,
  hideEmbeddedTicker = false,
}) => {
  const [initialFilters] = useState<PersistedNewsFilters>(() =>
    readInitialPersistedNewsFilters()
  );
  const [selectedCategory, setSelectedCategory] = useState<NewsFilterCategory>(
    initialFilters.category
  );
  const [selectedSentiment, setSelectedSentiment] = useState<NewsFilterSentiment>(
    initialFilters.sentiment
  );
  const [selectedTimeRange, setSelectedTimeRange] = useState<NewsTimeRange>(
    initialFilters.timeRange
  );
  const [selectedPublisherGroup, setSelectedPublisherGroup] = useState<NewsPublisherGroup>(
    initialFilters.publisherGroup
  );
  const [onlyWatchlist, setOnlyWatchlist] = useState<boolean>(initialFilters.onlyWatchlist);
  const [onlyBookmarked, setOnlyBookmarked] = useState<boolean>(initialFilters.onlyBookmarked);
  const [onlyVideoView, setOnlyVideoView] = useState<boolean>(initialFilters.onlyVideoView);
  const [onlyWithImagesInWire, setOnlyWithImagesInWire] = useState<boolean>(
    initialFilters.onlyWithImagesInWire
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialFilters.searchQuery);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedTickerFilter, setSelectedTickerFilter] = useState<string | null>(
    initialFilters.tickerFilter
  );

  const persistedFilterState = useMemo<PersistedNewsFilters>(
    () => ({
      category: selectedCategory,
      sentiment: selectedSentiment,
      timeRange: selectedTimeRange,
      publisherGroup: selectedPublisherGroup,
      onlyWatchlist,
      onlyBookmarked,
      onlyVideoView,
      onlyWithImagesInWire,
      searchQuery,
      tickerFilter: selectedTickerFilter,
    }),
    [
      selectedCategory,
      selectedSentiment,
      selectedTimeRange,
      selectedPublisherGroup,
      onlyWatchlist,
      onlyBookmarked,
      onlyVideoView,
      onlyWithImagesInWire,
      searchQuery,
      selectedTickerFilter,
    ]
  );

  useEffect(() => {
    persistNewsFiltersToBrowser(persistedFilterState);
  }, [persistedFilterState]);
  // Default TRUE agar pengguna langsung melihat ringkasan pasar begitu masuk ke halaman Berita
  const [isMarketSummaryExpanded, setIsMarketSummaryExpanded] = useState<boolean>(true);
  const [showAllCompactStories, setShowAllCompactStories] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);
  const [previewStoryId, setPreviewStoryId] = useState<string | null>(null);
  const [hoveredWireStory, setHoveredWireStory] = useState<LiveMarketNewsItem | null>(null);
  const [focusedWireIndex, setFocusedWireIndex] = useState<number | null>(null);
  const [todayWibKey] = useState<string>(() => getJakartaDateKey(new Date()));

  const newsRootRef = useRef<HTMLDivElement | null>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const briefSectionRef = useRef<HTMLDivElement | null>(null);

  const { bookmarkedItems, toggleBookmark, watchlistNotes: cloudWatchlistNotes } = useUserCloudData();
  const activeWatchlistNotes = propWatchlistNotes ?? cloudWatchlistNotes;
  const [extraNewsQuotes, setExtraNewsQuotes] = useState<Record<string, MarketQuote>>({});
  const fetchedNewsTickersRef = useRef<Set<string>>(new Set());
  const [catalystState, setCatalystState] = useState<{
    key: string;
    events: IdxCatalystEvent[];
  }>({ key: "", events: [] });

  const watchlistFetchKey = useMemo(
    () => `${provider}|${[...watchlistTickers].sort().join(",")}`,
    [provider, watchlistTickers]
  );
  const isCatalystsLoading = catalystState.key !== watchlistFetchKey;

  useEffect(() => {
    const controller = new AbortController();
    getCatalystsLedger(watchlistTickers, undefined, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setCatalystState({
        key: watchlistFetchKey,
        events: res.events,
      });
    });

    return () => {
      controller.abort();
    };
  }, [watchlistFetchKey, watchlistTickers]);

  const missingNewsTickerKey = useMemo(() => {
    if (provider !== "yahoo" || liveNewsItems.length === 0) return "";
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const item of liveNewsItems) {
      for (const raw of item.tickers) {
        const t = raw.trim().toUpperCase();
        if (!/^[A-Z]{4}$/.test(t) || seen.has(t)) continue;
        seen.add(t);
        if (!quotes?.[t]) {
          missing.push(t);
        }
        if (missing.length >= 24) break;
      }
      if (missing.length >= 24) break;
    }
    return missing.join(",");
  }, [provider, liveNewsItems, quotes]);

  useEffect(() => {
    if (!missingNewsTickerKey) return;
    const tickersToFetch = missingNewsTickerKey
      .split(",")
      .filter((t) => Boolean(t) && !fetchedNewsTickersRef.current.has(t));
    if (tickersToFetch.length === 0) return;

    const controller = new AbortController();
    void getQuotes(tickersToFetch, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || !data?.quotes) return;
        if (data.provider !== "yahoo") return;
        for (const t of tickersToFetch) {
          fetchedNewsTickersRef.current.add(t);
        }
        setExtraNewsQuotes((prev) => ({ ...prev, ...data.quotes }));
      })
      .catch(() => {
        // Fallback diam ke badge kode emiten saja jika quote ekstra gagal dimuat
      });

    return () => controller.abort();
  }, [missingNewsTickerKey]);

  const allNewsQuotes = useMemo<Record<string, MarketQuote>>(
    () => ({
      ...extraNewsQuotes,
      ...(quotes ?? {}),
    }),
    [extraNewsQuotes, quotes]
  );
  const bookmarkedIds = useMemo(
    () => new Set(bookmarkedItems.map((item) => item.id)),
    [bookmarkedItems]
  );

  const handleToggleBookmark = useCallback(
    (story: LiveMarketNewsItem) => {
      toggleBookmark(story);
    },
    [toggleBookmark]
  );

  useEffect(() => {
    const el = filterBarRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const handleFallbackScroll = () => {
        setShowScrollTop(window.scrollY > 560);
      };
      window.addEventListener("scroll", handleFallbackScroll, { passive: true });
      return () => window.removeEventListener("scroll", handleFallbackScroll);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const passedAbove = !entry.isIntersecting && entry.boundingClientRect.bottom <= 72;
        setShowScrollTop(passedAbove);
      },
      {
        root: null,
        rootMargin: "-64px 0px 0px 0px",
        threshold: 0,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleScrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleFocusSearch = useCallback(() => {
    if (!searchInputRef.current) return;
    searchInputRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    searchInputRef.current.focus();
    searchInputRef.current.select();
  }, []);

  const handleJumpToBrief = useCallback(() => {
    setIsMarketSummaryExpanded(true);
    briefSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleToggleBriefTicker = useCallback((ticker: string) => {
    setSelectedTickerFilter((prev) => (prev === ticker ? null : ticker));
    setShowAllCompactStories(false);
    setFocusedWireIndex(null);
  }, []);

  const handleRetryLiveNews = useCallback(() => {
    setShowAllCompactStories(false);
    setFocusedWireIndex(null);
    onRefreshLiveNews?.();
  }, [onRefreshLiveNews]);

  const resetFilters = useCallback(() => {
    setSelectedCategory(DEFAULT_NEWS_FILTERS.category);
    setSelectedSentiment(DEFAULT_NEWS_FILTERS.sentiment);
    setSelectedTimeRange(DEFAULT_NEWS_FILTERS.timeRange);
    setSelectedPublisherGroup(DEFAULT_NEWS_FILTERS.publisherGroup);
    setOnlyWatchlist(DEFAULT_NEWS_FILTERS.onlyWatchlist);
    setOnlyBookmarked(DEFAULT_NEWS_FILTERS.onlyBookmarked);
    setOnlyVideoView(DEFAULT_NEWS_FILTERS.onlyVideoView);
    setOnlyWithImagesInWire(DEFAULT_NEWS_FILTERS.onlyWithImagesInWire);
    setSearchQuery(DEFAULT_NEWS_FILTERS.searchQuery);
    setSelectedTickerFilter(DEFAULT_NEWS_FILTERS.tickerFilter);
    setShowAllCompactStories(false);
    setFocusedWireIndex(null);
    setHoveredWireStory(null);
    persistNewsFiltersToBrowser(DEFAULT_NEWS_FILTERS);
  }, []);

  const watchlistSet = useMemo(
    () => new Set(watchlistTickers.map((t) => t.trim().toUpperCase()).filter(Boolean)),
    [watchlistTickers]
  );

  const hasActiveFilters = hasNonDefaultNewsFilters(persistedFilterState);

  const activeNewsPool = useMemo(
    () =>
      onlyBookmarked
        ? resolveBookmarkedNewsPool(liveNewsItems, bookmarkedItems)
        : liveNewsItems,
    [onlyBookmarked, liveNewsItems, bookmarkedItems]
  );

  const todayNewsCount = useMemo(
    () => countTodayNewsItems(activeNewsPool, todayWibKey),
    [activeNewsPool, todayWibKey]
  );

  const liveWatchlistCount = useMemo(() => {
    if (watchlistSet.size === 0) return 0;
    return activeNewsPool.filter((item) => item.tickers.some((t) => watchlistSet.has(t))).length;
  }, [activeNewsPool, watchlistSet]);

  const categoryCounts = useMemo(
    () =>
      computeNewsCategoryCounts(activeNewsPool, {
        sentiment: selectedSentiment,
        onlyWatchlist,
        watchlistSet,
        searchQuery: deferredSearchQuery,
        tickerFilter: selectedTickerFilter,
        timeRange: selectedTimeRange,
        todayWibKey,
        publisherGroup: selectedPublisherGroup,
      }),
    [
      activeNewsPool,
      selectedSentiment,
      onlyWatchlist,
      watchlistSet,
      deferredSearchQuery,
      selectedTickerFilter,
      selectedTimeRange,
      todayWibKey,
      selectedPublisherGroup,
    ]
  );

  const publisherCounts = useMemo(
    () =>
      computeNewsPublisherCounts(activeNewsPool, {
        category: selectedCategory,
        sentiment: selectedSentiment,
        onlyWatchlist,
        watchlistSet,
        searchQuery: deferredSearchQuery,
        tickerFilter: selectedTickerFilter,
        timeRange: selectedTimeRange,
        todayWibKey,
      }),
    [
      activeNewsPool,
      selectedCategory,
      selectedSentiment,
      onlyWatchlist,
      watchlistSet,
      deferredSearchQuery,
      selectedTickerFilter,
      selectedTimeRange,
      todayWibKey,
    ]
  );

  const filteredLiveNews = useMemo(
    () =>
      filterLiveNewsItems(activeNewsPool, {
        category: selectedCategory,
        sentiment: selectedSentiment,
        onlyWatchlist,
        watchlistSet,
        searchQuery: deferredSearchQuery,
        tickerFilter: selectedTickerFilter,
        timeRange: selectedTimeRange,
        todayWibKey,
        publisherGroup: selectedPublisherGroup,
      }),
    [
      activeNewsPool,
      selectedCategory,
      selectedSentiment,
      onlyWatchlist,
      watchlistSet,
      deferredSearchQuery,
      selectedTickerFilter,
      selectedTimeRange,
      todayWibKey,
      selectedPublisherGroup,
    ]
  );

  const filteredPhotoNewsCount = useMemo(
    () => filteredLiveNews.filter((item) => Boolean(item.imageUrl)).length,
    [filteredLiveNews]
  );

  const deterministicBrief = useMemo(
    () => buildLiveMarketBrief(liveNewsItems, macroTickers),
    [liveNewsItems, macroTickers]
  );
  const activeBrief = aiMarketBrief || deterministicBrief;

  const activeCatalystEvents = useMemo(() => {
    if (catalystState.key === watchlistFetchKey && catalystState.events.length > 0) {
      return catalystState.events;
    }
    return provider === "illustrative" ? getIllustrativeCatalystFixtures(todayWibKey) : [];
  }, [catalystState, watchlistFetchKey, provider, todayWibKey]);

  const morningDigest = useMemo(
    () =>
      buildMorningIdxDigest({
        liveNewsItems,
        macroTickers,
        customWatchlist: watchlistTickers,
        quotes: allNewsQuotes,
        provider,
        watchlistNotes: activeWatchlistNotes,
        catalystEvents: activeCatalystEvents,
      }),
    [
      liveNewsItems,
      macroTickers,
      watchlistTickers,
      allNewsQuotes,
      provider,
      activeWatchlistNotes,
      activeCatalystEvents,
    ]
  );

  const watchlistCatalystDigest = useMemo(
    () =>
      buildWatchlistCatalystGroups({
        customWatchlist: watchlistTickers,
        quotes: allNewsQuotes,
        provider,
        watchlistNotes: activeWatchlistNotes,
        liveNewsItems,
        catalystEvents: activeCatalystEvents,
        todayWibKey,
      }),
    [
      watchlistTickers,
      allNewsQuotes,
      provider,
      activeWatchlistNotes,
      liveNewsItems,
      activeCatalystEvents,
      todayWibKey,
    ]
  );

  const marketQaItems = useMemo(
    () => buildMarketQaInsights(liveNewsItems, macroTickers),
    [liveNewsItems, macroTickers]
  );

  const editorialBuckets = useMemo(
    () => allocateEditorialBuckets(filteredLiveNews, watchlistSet),
    [filteredLiveNews, watchlistSet]
  );

  const wirePool = useMemo(
    () =>
      onlyWithImagesInWire
        ? editorialBuckets.compactStories.filter((story) => Boolean(story.imageUrl))
        : editorialBuckets.compactStories,
    [editorialBuckets.compactStories, onlyWithImagesInWire]
  );

  const visibleWireStories = useMemo(
    () => (showAllCompactStories ? wirePool : wirePool.slice(0, INITIAL_WIRE_VISIBLE_COUNT)),
    [showAllCompactStories, wirePool]
  );
  const hiddenWireCount = Math.max(0, wirePool.length - INITIAL_WIRE_VISIBLE_COUNT);

  const safeFocusedWireIndex =
    focusedWireIndex !== null && focusedWireIndex < visibleWireStories.length
      ? focusedWireIndex
      : null;

  // Urutan datar seluruh artikel tampil untuk navigasi Sebelumnya/Berikutnya di dalam Reader Drawer
  const orderedPreviewList = useMemo(() => {
    const list: LiveMarketNewsItem[] = [];
    if (editorialBuckets.leadStory) list.push(editorialBuckets.leadStory);
    list.push(...editorialBuckets.gridStories);
    if (editorialBuckets.overlayStory) list.push(editorialBuckets.overlayStory);
    list.push(...editorialBuckets.stackedStories);
    list.push(...wirePool);
    return list;
  }, [editorialBuckets, wirePool]);

  const activePreviewIndex = useMemo(() => {
    if (!previewStoryId) return -1;
    return orderedPreviewList.findIndex((item) => item.id === previewStoryId);
  }, [orderedPreviewList, previewStoryId]);

  const activePreviewStory = useMemo(() => {
    if (!previewStoryId) return null;
    if (activePreviewIndex >= 0) return orderedPreviewList[activePreviewIndex];
    return (
      liveNewsItems.find((item) => item.id === previewStoryId) ||
      bookmarkedItems.find((item) => item.id === previewStoryId) ||
      null
    );
  }, [previewStoryId, activePreviewIndex, orderedPreviewList, liveNewsItems, bookmarkedItems]);

  const handleOpenPreview = useCallback((story: LiveMarketNewsItem) => {
    setHoveredWireStory(null);
    setPreviewStoryId(story.id);
  }, []);

  const handleClosePreview = useCallback(() => {
    setPreviewStoryId(null);
  }, []);

  const handleNavigatePreview = useCallback(
    (direction: "prev" | "next") => {
      if (activePreviewIndex < 0) return;
      const nextIdx =
        direction === "prev"
          ? Math.max(0, activePreviewIndex - 1)
          : Math.min(orderedPreviewList.length - 1, activePreviewIndex + 1);
      const nextItem = orderedPreviewList[nextIdx];
      if (nextItem) setPreviewStoryId(nextItem.id);
    },
    [activePreviewIndex, orderedPreviewList]
  );

  // Pintasan keyboard cepat: '/' cari, 'J'/'K' pindah sorotan Kawat Pasar, 'Enter' buka Pratinjau, 'Esc' bersihkan
  useEffect(() => {
    if (previewStoryId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);

      if (isEditable) {
        if (event.key === "Escape" && target === searchInputRef.current) {
          searchInputRef.current?.blur();
        }
        return;
      }

      if (event.key === "/") {
        event.preventDefault();
        handleFocusSearch();
        return;
      }

      if (event.key === "Escape") {
        setFocusedWireIndex(null);
        setHoveredWireStory(null);
        return;
      }

      if ((event.key === "j" || event.key === "J") && visibleWireStories.length > 0) {
        event.preventDefault();
        const nextIdx =
          safeFocusedWireIndex === null
            ? 0
            : Math.min(visibleWireStories.length - 1, safeFocusedWireIndex + 1);
        setFocusedWireIndex(nextIdx);
        document
          .querySelector<HTMLElement>(`[data-wire-index="${nextIdx}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }

      if ((event.key === "k" || event.key === "K") && visibleWireStories.length > 0) {
        event.preventDefault();
        const prevIdx =
          safeFocusedWireIndex === null ? 0 : Math.max(0, safeFocusedWireIndex - 1);
        setFocusedWireIndex(prevIdx);
        document
          .querySelector<HTMLElement>(`[data-wire-index="${prevIdx}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }

      if (
        event.key === "Enter" &&
        safeFocusedWireIndex !== null &&
        tag !== "BUTTON" &&
        tag !== "A"
      ) {
        const story = visibleWireStories[safeFocusedWireIndex];
        if (story) {
          event.preventDefault();
          handleOpenPreview(story);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewStoryId, visibleWireStories, safeFocusedWireIndex, handleFocusSearch, handleOpenPreview]);

  const filterStateKey = `${selectedCategory}-${selectedSentiment}-${selectedTimeRange}-${selectedPublisherGroup}-${onlyWatchlist}-${onlyBookmarked}-${selectedTickerFilter || ""}-${deferredSearchQuery}`;

  return (
    <NewsQuotesContext.Provider value={allNewsQuotes}>
    <MotionConfig reducedMotion="user">
      <NewsAmbientBackground contained={hideEmbeddedTicker} />
      <NewsScrollProgressBar />

      <div ref={newsRootRef} className="relative z-10 w-full text-[#1D1F23] font-sans">
        <div className="max-w-7xl mx-auto py-5 space-y-5">
          {/* Compact Broadsheet Masthead */}
          <header className="border-b-2 border-[#1D1F23] pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#676E7E]">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    provider === "yahoo" ? "bg-[#0D6343]" : "bg-[#848B99]"
                  }`}
                  aria-hidden="true"
                />
                <span>Market Desk Indonesia &bull; Arsip 3 Hari Terakhir</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-serif font-bold text-[#1D1F23] tracking-tight leading-tight">
                Headline pasar &amp; makro hari ini
              </h1>
              <p className="text-xs sm:text-sm text-[#5A6068]">
                Update berita market terkurasi dari CNBC Indonesia, ANTARA, CNN Indonesia, Kontan &amp; Google News IDX.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#676E7E]">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F4F3EE] border border-[#E5E5DC] font-mono text-[11px] tnum">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      provider === "yahoo" ? "bg-[#2EB886]" : "bg-[#848B99]"
                    }`}
                    aria-hidden="true"
                  />
                  <strong className="text-[#1D1F23]">
                    <CountUpNumber value={todayNewsCount} />
                  </strong>
                  <span>baru hari ini</span>
                  <span className="text-[#C5C7CE]">/</span>
                  <span>
                    <CountUpNumber value={liveNewsItems.length} /> total
                  </span>
                  {liveNewsUpdatedAtWib && (
                    <>
                      <span className="text-[#C5C7CE]">&bull;</span>
                      <span>{liveNewsUpdatedAtWib}</span>
                    </>
                  )}
                </span>

                {provider === "yahoo" && (
                  <MagneticButton
                    onClick={handleRetryLiveNews}
                    disabled={isLiveNewsLoading}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 bg-[#F4F3EE] hover:bg-[#1D1F23] text-[#1D1F23] hover:text-white border border-[#D5D7DC] hover:border-[#1D1F23] text-xs font-medium transition disabled:opacity-50"
                    title="Muat ulang berita pasar terkini"
                  >
                    <RotateCcw
                      className={`w-3 h-3 text-[#1E7B85] ${isLiveNewsLoading ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span>Segarkan</span>
                  </MagneticButton>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#848B99]"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="news-search-input"
                  name="newsSearch"
                  type="text"
                  aria-label="Cari berita atau kode saham"
                  placeholder="Cari berita atau kode saham... (/)"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowAllCompactStories(false);
                    setFocusedWireIndex(null);
                  }}
                  className="w-full h-[38px] pl-9 pr-8 bg-[#FBFBFA] border border-[#D5D7DC] rounded-none text-xs text-[#1D1F23] placeholder-[#848B99] focus:outline-none focus:border-[#1E7B85] transition-colors"
                />
                <AnimatePresence>
                  {searchQuery.length > 0 && (
                    <motion.button
                      key="clear-search"
                      type="button"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => {
                        setSearchQuery("");
                        setShowAllCompactStories(false);
                      }}
                      aria-label="Bersihkan pencarian berita"
                      className="p-1 absolute right-1.5 top-1/2 -translate-y-1/2 text-[#848B99] hover:text-[#1D1F23] transition"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          {/* Embedded Sharp Macro Ticker Strip (disembunyikan bila Orbital Velocity Ticker global aktif) */}
          {!hideEmbeddedTicker && (
            <MarketTicker
              provider={provider}
              tickers={macroTickers}
              isMacroFallback={isMacroFallback}
              isLoading={isMacroLoading}
              theme="light"
              embedded
              sharp
            />
          )}

          {/* Ringkasan Pasar & Morning IDX Brief — Otomatis Terbuka + Dual-Axis Lensa & Stepper */}
          {(liveNewsItems.length > 0 || macroTickers.length > 0) && (
            <div ref={briefSectionRef} className="scroll-mt-20">
              <MarketBriefPanel
                activeBrief={activeBrief}
                morningDigest={morningDigest}
                liveNewsItems={liveNewsItems}
                macroTickers={macroTickers}
                todayNewsCount={todayNewsCount}
                todayWibKey={todayWibKey}
                selectedTickerFilter={selectedTickerFilter}
                isExpanded={isMarketSummaryExpanded}
                onToggleExpanded={() => setIsMarketSummaryExpanded((prev) => !prev)}
                onToggleBriefTicker={handleToggleBriefTicker}
                onRequestAiBrief={onRequestAiBrief}
                isAiBriefLoading={isAiBriefLoading}
                aiBriefNotice={aiBriefNotice}
                onOpenStoryPreview={handleOpenPreview}
                onSelectStockFromNews={onSelectStockFromNews}
              />
            </div>
          )}

          <div ref={filterBarRef} className="relative z-30">
            <NewsFilterBar
              provider={provider}
              totalLiveNewsCount={liveNewsItems.length}
              todayNewsCount={todayNewsCount}
              categoryCounts={categoryCounts}
              publisherCounts={publisherCounts}
              selectedCategory={selectedCategory}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                setShowAllCompactStories(false);
              }}
              selectedTimeRange={selectedTimeRange}
              onSelectTimeRange={(range) => {
                setSelectedTimeRange(range);
                setShowAllCompactStories(false);
              }}
              watchlistSize={watchlistSet.size}
              liveWatchlistCount={liveWatchlistCount}
              onlyWatchlist={onlyWatchlist}
              onToggleWatchlist={() => {
                setOnlyWatchlist((prev) => !prev);
                setShowAllCompactStories(false);
              }}
              onOpenTerminalWatchlist={onOpenTerminalWatchlist}
              selectedSentiment={selectedSentiment}
              onSelectSentiment={(sentiment) => {
                setSelectedSentiment(sentiment);
                setShowAllCompactStories(false);
                setFocusedWireIndex(null);
              }}
              selectedPublisherGroup={selectedPublisherGroup}
              onSelectPublisherGroup={(group) => {
                setSelectedPublisherGroup(group);
                setOnlyVideoView(false);
                setShowAllCompactStories(false);
                setFocusedWireIndex(null);
              }}
              onlyVideoView={onlyVideoView}
              onToggleVideoView={() => {
                setOnlyVideoView((prev) => !prev);
                setOnlyBookmarked(false);
                setShowAllCompactStories(false);
                setFocusedWireIndex(null);
              }}
              onlyBookmarked={onlyBookmarked}
              bookmarkedCount={bookmarkedItems.length}
              onToggleBookmarkedView={() => {
                setOnlyBookmarked((prev) => !prev);
                setOnlyVideoView(false);
                setShowAllCompactStories(false);
                setFocusedWireIndex(null);
              }}
              selectedTickerFilter={selectedTickerFilter}
              filteredLiveNewsCount={filteredLiveNews.length}
              activeBriefHeadline={activeBrief.headline}
              onClearTickerFilter={() => setSelectedTickerFilter(null)}
              onSelectStockFromNews={onSelectStockFromNews}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={resetFilters}
            />
          </div>

          {/* Radar Katalis & Berita Per Emiten Watchlist */}
          {!onlyBookmarked && !onlyVideoView && (
            <WatchlistCatalystDigest
              digest={watchlistCatalystDigest}
              isLoading={isCatalystsLoading}
              todayWibKey={todayWibKey}
              selectedTickerFilter={selectedTickerFilter}
              onFilterByTicker={handleToggleBriefTicker}
              onOpenStoryPreview={handleOpenPreview}
              onSelectStockFromNews={onSelectStockFromNews}
              onOpenTerminalWatchlist={onOpenTerminalWatchlist}
            />
          )}

          {/* KONTEN BERITA BROADSHEET INTERAKTIF */}
          {provider !== "yahoo" ? (
            <div className="py-12 px-4 text-center space-y-2 text-xs text-[#676E7E] border border-[#E5E5DC] bg-[#F4F3EE]">
              <p className="font-serif font-bold text-base text-[#1D1F23]">
                Mode data ilustrasi sedang aktif
              </p>
              <p className="max-w-md mx-auto">
                Feed berita RSS pasar modal real-time (CNBC Indonesia, ANTARA, CNN Indonesia Ekonomi, Kontan &amp; Google News IDX) aktif ketika penyedia data Yahoo Finance diaktifkan.
              </p>
            </div>
          ) : onlyVideoView ? (
            <NewsVideoDesk
              provider={provider}
              publisherGroup={selectedPublisherGroup}
              liveNewsItems={liveNewsItems}
              watchlistSet={watchlistSet}
              mode="archive"
              onCloseArchive={() => setOnlyVideoView(false)}
              onSelectStockFromNews={onSelectStockFromNews}
            />
          ) : isLiveNewsLoading && liveNewsItems.length === 0 ? (
            <BroadsheetNewsSkeleton />
          ) : (
            <div className="space-y-10 pt-1">
              {/* Band 1: 01 / SPOTLIGHT VIDEO & SIARAN — diletakkan di luar key={filterStateKey} agar playback YouTube & fetch /api/news/videos tidak reset saat ganti filter/pencarian */}
              {!onlyBookmarked &&
                (selectedPublisherGroup === "ALL" || selectedPublisherGroup === "CNBC") && (
                  <NewsVideoDesk
                    provider={provider}
                    publisherGroup={selectedPublisherGroup}
                    liveNewsItems={liveNewsItems}
                    watchlistSet={watchlistSet}
                    mode="spotlight"
                    onOpenArchive={() => setOnlyVideoView(true)}
                    onSelectStockFromNews={onSelectStockFromNews}
                  />
                )}

              {filteredLiveNews.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  className="py-12 text-center space-y-3 text-xs text-[#676E7E] border border-[#E5E5DC] bg-[#F4F3EE]"
                >
                  <p>
                    {onlyBookmarked && bookmarkedItems.length === 0
                      ? "Belum ada berita tersimpan. Klik tombol Simpan pada kartu berita atau panel pratinjau untuk menambahkannya."
                      : liveNewsItems.length === 0
                      ? "Berita pasar terkini belum dapat dimuat dari sumber RSS saat ini."
                      : selectedTimeRange === "TODAY"
                      ? "Belum ada berita yang cocok untuk hari ini (WIB) pada filter yang dipilih."
                      : "Tidak ada berita terkini yang cocok dengan filter pencarian Anda."}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {liveNewsItems.length === 0 ? (
                      <button
                        type="button"
                        onClick={handleRetryLiveNews}
                        className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#FBFBFA] hover:bg-[#E5E5DC] text-[#1D1F23] border border-[#D5D7DC] transition font-medium"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#1E7B85]" aria-hidden="true" />
                        <span>Coba Lagi</span>
                      </button>
                    ) : (
                      hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="inline-flex items-center px-3.5 py-2 bg-[#FBFBFA] hover:bg-[#1D1F23] hover:text-white text-[#1D1F23] border border-[#1D1F23] transition font-medium"
                        >
                          Reset filter
                        </button>
                      )
                    )}
                  </div>
                </motion.div>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={filterStateKey}
                    initial={{ opacity: 0.4, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0.4 }}
                    transition={{ duration: 0.24, ease: EASE_PREMIUM }}
                    className="space-y-10"
                  >
                    {/* Band 2 (atau 01 bila non-video): SOROTAN PASAR MODAL & MAKRO UTAMA */}
                {editorialBuckets.leadStory && (
                  <section className="space-y-6">
                    <div className="border-b border-[#D5D7DC] pb-2 flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#1E7B85]">
                          {!onlyBookmarked &&
                          (selectedPublisherGroup === "ALL" || selectedPublisherGroup === "CNBC")
                            ? "02 /"
                            : "01 /"}
                        </span>
                        <p className="text-base sm:text-lg italic text-[#676E7E]">
                          Sorotan{" "}
                          <strong className="text-[#1D1F23] font-semibold not-italic">
                            pasar modal &amp; makro utama
                          </strong>
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#848B99] tnum">
                        {filteredPhotoNewsCount} berita bergambar &bull; Klik tajuk untuk pratinjau cepat
                      </span>
                    </div>

                    <EditorialReveal y={14}>
                      <LeadBroadsheetHero
                        key={editorialBuckets.leadStory.id}
                        story={editorialBuckets.leadStory}
                        watchlistSet={watchlistSet}
                        todayWibKey={todayWibKey}
                        onSelectStockFromNews={onSelectStockFromNews}
                        onAskAiLiveNews={onAskAiLiveNews}
                        onOpenPreview={handleOpenPreview}
                        isBookmarked={bookmarkedIds.has(editorialBuckets.leadStory.id)}
                        onToggleBookmark={handleToggleBookmark}
                      />
                    </EditorialReveal>

                    {/* 3-Column Image-Top Grid */}
                    {editorialBuckets.gridStories.length > 0 && (
                      <div className="pt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-8">
                        {editorialBuckets.gridStories.map((story, idx) => (
                          <EditorialReveal key={story.id} delay={idx * 0.06} y={16}>
                            <EditorialGridCard
                              story={story}
                              watchlistSet={watchlistSet}
                              todayWibKey={todayWibKey}
                              onSelectStockFromNews={onSelectStockFromNews}
                              onAskAiLiveNews={onAskAiLiveNews}
                              onOpenPreview={handleOpenPreview}
                              isBookmarked={bookmarkedIds.has(story.id)}
                              onToggleBookmark={handleToggleBookmark}
                            />
                          </EditorialReveal>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Band 2 (Warm Stone): 02 / DINAMIKA EMITEN — Overlay Feature + Thumbnail Stacked Editorial */}
                {(editorialBuckets.overlayStory || editorialBuckets.stackedStories.length > 0) && (
                  <section className="bg-[#F4F3EE]/88 backdrop-blur-[2px] border-y border-[#E5E5DC] px-4 sm:px-7 py-7 space-y-6">
                    <div className="border-b border-[#D5D7DC] pb-2 flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#1E7B85]">
                          {!onlyBookmarked &&
                          (selectedPublisherGroup === "ALL" || selectedPublisherGroup === "CNBC")
                            ? "03 /"
                            : "02 /"}
                        </span>
                        <p className="text-base sm:text-lg italic text-[#676E7E]">
                          Dinamika emiten &amp;{" "}
                          <strong className="text-[#1D1F23] font-semibold not-italic">
                            liputan pilihan redaksi
                          </strong>
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#848B99]">
                        Pilihan visual &amp; lintas sektor
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
                      {editorialBuckets.overlayStory && (
                        <EditorialReveal className="lg:col-span-4" y={18}>
                          <EditorialOverlayFeature
                            key={editorialBuckets.overlayStory.id}
                            story={editorialBuckets.overlayStory}
                            watchlistSet={watchlistSet}
                            todayWibKey={todayWibKey}
                            onSelectStockFromNews={onSelectStockFromNews}
                            onAskAiLiveNews={onAskAiLiveNews}
                            onOpenPreview={handleOpenPreview}
                            isBookmarked={bookmarkedIds.has(editorialBuckets.overlayStory.id)}
                            onToggleBookmark={handleToggleBookmark}
                          />
                        </EditorialReveal>
                      )}

                      {editorialBuckets.stackedStories.length > 0 && (
                        <div
                          className={`${
                            editorialBuckets.overlayStory
                              ? "lg:col-span-8 flex flex-col justify-between space-y-5"
                              : "lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6"
                          }`}
                        >
                          {editorialBuckets.stackedStories.map((story, idx) => (
                            <EditorialReveal key={story.id} delay={idx * 0.05} y={14}>
                              <EditorialStackedItem
                                story={story}
                                watchlistSet={watchlistSet}
                                todayWibKey={todayWibKey}
                                onSelectStockFromNews={onSelectStockFromNews}
                                onAskAiLiveNews={onAskAiLiveNews}
                                onOpenPreview={handleOpenPreview}
                                isBookmarked={bookmarkedIds.has(story.id)}
                                onToggleBookmark={handleToggleBookmark}
                              />
                            </EditorialReveal>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* Band 4 (atau 03 bila non-video): KONTEKS PASAR */}
                {!onlyBookmarked && marketQaItems.length > 0 && (
                  <EditorialReveal y={14}>
                    <MarketQaAccordion
                      items={marketQaItems}
                      watchlistSet={watchlistSet}
                      sectionNumber={
                        provider === "yahoo" &&
                        (selectedPublisherGroup === "ALL" || selectedPublisherGroup === "CNBC")
                          ? "04 /"
                          : "03 /"
                      }
                      onOpenStoryPreview={handleOpenPreview}
                      onSelectStockFromNews={onSelectStockFromNews}
                    />
                  </EditorialReveal>
                )}

                {/* Band 5: KAWAT PASAR — Indeks Editorial 4-Kolom ala NewMinds (Arsip Maks. 3 Hari) */}
                {editorialBuckets.compactStories.length > 0 && (
                  <section
                    className="space-y-4"
                    onMouseLeave={() => setHoveredWireStory(null)}
                  >
                    <div className="border-b-2 border-[#1D1F23] pb-2.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#1E7B85]">
                          {provider === "yahoo" &&
                          !onlyBookmarked &&
                          (selectedPublisherGroup === "ALL" || selectedPublisherGroup === "CNBC")
                            ? "05 /"
                            : "04 /"}
                        </span>
                        <h2 className="text-base sm:text-lg font-serif font-bold text-[#1D1F23]">
                          Kawat pasar &amp; arsip terkini
                        </h2>
                        <span className="font-mono text-[11px] text-[#676E7E] tnum">
                          ({wirePool.length} berita)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span className="hidden xl:inline-flex items-center gap-1.5 font-mono text-[10px] text-[#5A6068]">
                          <kbd className="px-1.5 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                            /
                          </kbd>
                          <span>Cari</span>
                          <span className="text-[#9CA3AF]">&bull;</span>
                          <kbd className="px-1.5 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                            J
                          </kbd>
                          <kbd className="px-1.5 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                            K
                          </kbd>
                          <span>Navigasi</span>
                          <span className="text-[#9CA3AF]">&bull;</span>
                          <kbd className="px-1.5 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                            Enter
                          </kbd>
                          <span>Baca</span>
                        </span>

                        <button
                          type="button"
                          aria-pressed={onlyWithImagesInWire}
                          onClick={() => {
                            setOnlyWithImagesInWire((prev) => !prev);
                            setShowAllCompactStories(false);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-medium transition ${
                            onlyWithImagesInWire
                              ? "bg-[#1E7B85] text-white border-[#1E7B85]"
                              : "bg-[#F4F3EE] text-[#4E5563] hover:text-[#1D1F23] hover:border-[#1E7B85] border-[#D5D7DC]"
                          }`}
                        >
                          <ImageIcon className="w-3 h-3" aria-hidden="true" />
                          <span>Hanya bergambar</span>
                        </button>
                      </div>
                    </div>

                    {wirePool.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#676E7E] bg-[#F4F3EE] border border-[#E5E5DC]">
                        Tidak ada berita bergambar pada kawat pasar untuk filter ini.{" "}
                        <button
                          type="button"
                          onClick={() => setOnlyWithImagesInWire(false)}
                          className="font-semibold text-[#1E7B85] hover:underline"
                        >
                          Tampilkan semua
                        </button>
                      </div>
                    ) : (
                      <div>
                        {/* Header Kolom Desktop */}
                        <div className="hidden lg:grid lg:grid-cols-12 gap-5 px-0 pb-2 text-[10px] font-mono uppercase tracking-[0.12em] text-[#848B99] border-b border-[#E5E5DC]">
                          <div className="col-span-2">Indeks / Waktu</div>
                          <div className="col-span-6">Berita &amp; Ringkasan</div>
                          <div className="col-span-2">Sumber / Emiten</div>
                          <div className="col-span-2 text-right">Tindakan</div>
                        </div>

                        <div className="divide-y divide-transparent">
                          {visibleWireStories.map((story, idx) => (
                            <EditorialReveal
                              key={story.id}
                              delay={idx < 6 ? idx * 0.035 : 0}
                              y={10}
                            >
                              <EditorialWireRow
                                index={idx}
                                story={story}
                                watchlistSet={watchlistSet}
                                todayWibKey={todayWibKey}
                                onSelectStockFromNews={onSelectStockFromNews}
                                onAskAiLiveNews={onAskAiLiveNews}
                                onOpenPreview={handleOpenPreview}
                                isBookmarked={bookmarkedIds.has(story.id)}
                                onToggleBookmark={handleToggleBookmark}
                                isKeyboardFocused={safeFocusedWireIndex === idx}
                                onHoverStart={setHoveredWireStory}
                                onHoverEnd={() =>
                                  setHoveredWireStory((prev) =>
                                    prev?.id === story.id ? null : prev
                                  )
                                }
                              />
                            </EditorialReveal>
                          ))}
                        </div>
                      </div>
                    )}

                    {(wirePool.length > INITIAL_WIRE_VISIBLE_COUNT ||
                      editorialBuckets.stackedStories.length > 0) && (
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
                        {wirePool.length > INITIAL_WIRE_VISIBLE_COUNT && (
                          <MagneticButton
                            onClick={() => setShowAllCompactStories((prev) => !prev)}
                            className="px-6 py-2.5 border border-[#1D1F23] bg-[#FBFBFA] hover:bg-[#1D1F23] text-[#1D1F23] hover:text-white text-xs font-semibold tracking-wide transition"
                          >
                            {showAllCompactStories
                              ? "Ringkas daftar kawat pasar"
                              : `Tampilkan ${hiddenWireCount} berita lainnya (hingga 3 hari)`}
                          </MagneticButton>
                        )}
                        <button
                          type="button"
                          onClick={handleScrollToTop}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#D5D7DC] hover:border-[#1D1F23] bg-[#FBFBFA] text-[#1D1F23] hover:text-[#1E7B85] text-xs font-semibold transition"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kembali ke atas</span>
                        </button>
                      </div>
                    )}
                  </section>
                )}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          )}

          {/* Unified Floating Quick-Action Pill Dock (menggabungkan Cari /, Hari ini, Tersimpan, Ringkasan, ↑ Atas) */}
          <NewsFloatingDock
            visible={showScrollTop && !previewStoryId}
            isTodayActive={selectedTimeRange === "TODAY"}
            todayCount={todayNewsCount}
            isSavedActive={onlyBookmarked}
            savedCount={bookmarkedItems.length}
            isAiModalOpen={isAiModalOpen}
            onFocusSearch={handleFocusSearch}
            onToggleToday={() => {
              setSelectedTimeRange((prev) => (prev === "TODAY" ? "ALL" : "TODAY"));
              setShowAllCompactStories(false);
              setFocusedWireIndex(null);
            }}
            onToggleSaved={() => {
              setOnlyBookmarked((prev) => !prev);
              setShowAllCompactStories(false);
              setFocusedWireIndex(null);
            }}
            onJumpToBrief={handleJumpToBrief}
            onScrollToTop={handleScrollToTop}
          />
        </div>
      </div>

      {/* Cursor-Following Floating Preview untuk 04 / Kawat Pasar (Desktop) */}
      <WireHoverPreview story={hoveredWireStory} disabled={Boolean(previewStoryId)} />

      {/* Right Slide-Over Quick-Reader Drawer */}
      <NewsReaderDrawer
        story={activePreviewStory}
        storyIndex={activePreviewIndex}
        totalStories={orderedPreviewList.length}
        watchlistSet={watchlistSet}
        quotes={allNewsQuotes}
        todayWibKey={todayWibKey}
        onClose={handleClosePreview}
        onNavigateStory={handleNavigatePreview}
        onSelectStockFromNews={onSelectStockFromNews}
        onAskAiLiveNews={onAskAiLiveNews}
        onBuildThesisBoard={onBuildThesisBoardFromNews}
        onOpenCanvasBoard={onOpenCanvasBoard}
        isBookmarked={activePreviewStory ? bookmarkedIds.has(activePreviewStory.id) : false}
        onToggleBookmark={handleToggleBookmark}
      />
    </MotionConfig>
    </NewsQuotesContext.Provider>
  );
};
