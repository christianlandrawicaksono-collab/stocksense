"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Network,
  Pause,
  Pin,
  Play,
  Sparkles,
  Square,
  Star,
  Volume2,
  X,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import type { LiveMarketNewsItem } from "@/types/market";
import { getCatalystsLedger, type MarketQuote } from "@/lib/market-data";
import { findCanvasBacklinks } from "@/lib/research-canvas";
import {
  extractCatalystsFromNews,
  getCatalystKindMeta,
  mergeAndSortCatalysts,
  type IdxCatalystEvent,
} from "@/lib/catalyst-ledger";
import {
  buildArticleAudioScript,
  computeStoryTickerDispersion,
  estimateReadingMinutes,
  resolveStoryTransmissionHint,
} from "@/lib/news-intelligence";
import { formatNewsCategoryLabel, formatNewsTimestamp, formatPersen, formatRupiah } from "@/lib/format";
import { isNewsFromToday } from "@/lib/news-brief";
import { AudioEqualizerBars, EASE_DRAWER, EASE_PREMIUM, MagneticButton } from "./newsMotion";
import { useSpeechSynthesisPlayer } from "./useSpeechSynthesisPlayer";

interface NewsReaderDrawerProps {
  story: LiveMarketNewsItem | null;
  storyIndex: number;
  totalStories: number;
  watchlistSet: ReadonlySet<string>;
  quotes?: Record<string, MarketQuote>;
  todayWibKey?: string;
  onClose: () => void;
  onNavigateStory: (direction: "prev" | "next") => void;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  onAskAiLiveNews?: (item: LiveMarketNewsItem) => void;
  onBuildThesisBoard?: (item: LiveMarketNewsItem) => void;
  onOpenCanvasBoard?: (boardId: string) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (item: LiveMarketNewsItem) => void;
}

function getSentimentVisual(sentiment: LiveMarketNewsItem["sentiment"]) {
  if (sentiment === "BULLISH") {
    return {
      label: "Positif",
      textClass: "text-[#0D6343]",
      barClass: "bg-[#2EB886]",
      note: "Nada berita cenderung mendukung minat beli atau sentimen sektor terkait.",
    };
  }
  if (sentiment === "BEARISH") {
    return {
      label: "Negatif",
      textClass: "text-[#B91C1C]",
      barClass: "bg-[#B91C1C]",
      note: "Nada berita mengindikasikan tekanan harga, risiko, atau kehati-hatian pasar.",
    };
  }
  return {
    label: "Netral",
    textClass: "text-[#4E5563]",
    barClass: "bg-[#1E7B85]",
    note: "Informasi bersifat deskriptif atau masih menunggu konfirmasi pelaku pasar.",
  };
}

const emptySubscribe = () => () => {};

export const NewsReaderDrawer: React.FC<NewsReaderDrawerProps> = ({
  story,
  storyIndex,
  totalStories,
  watchlistSet,
  quotes,
  todayWibKey,
  onClose,
  onNavigateStory,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onBuildThesisBoard,
  onOpenCanvasBoard,
  isBookmarked = false,
  onToggleBookmark,
}) => {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const shouldReduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusedRef = useRef<HTMLElement | null>(null);
  const backlinkContainerRef = useRef<HTMLDivElement | null>(null);
  const pinTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const { pinNewsToCanvas, canvasWorkspace } = useUserCloudData();
  const speech = useSpeechSynthesisPlayer();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [openBacklinkStoryId, setOpenBacklinkStoryId] = useState<string | null>(null);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [catalystState, setCatalystState] = useState<{
    key: string;
    events: IdxCatalystEvent[];
  }>({ key: "", events: [] });

  const storyId = story?.id ?? "";
  const storyTickersKey = story ? story.tickers.slice(0, 5).join(",") : "";
  const isCatalystsLoading = Boolean(story && storyTickersKey && catalystState.key !== storyTickersKey);

  const handleCloseDrawer = useCallback(() => {
    speech.stop();
    onClose();
  }, [speech, onClose]);

  const handleNavigateStory = useCallback(
    (direction: "prev" | "next") => {
      speech.stop();
      onNavigateStory(direction);
    },
    [speech, onNavigateStory]
  );

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Abaikan error Audio API saat unmount / pindah berita
        }
      }
    };
  }, [storyId]);

  useEffect(() => {
    if (!storyId || !storyTickersKey) return;
    const tickers = storyTickersKey.split(",").filter(Boolean);
    const controller = new AbortController();
    getCatalystsLedger(tickers, undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setCatalystState({
          key: storyTickersKey,
          events: res.events,
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setCatalystState({
          key: storyTickersKey,
          events: [],
        });
      });
    return () => {
      controller.abort();
    };
  }, [storyId, storyTickersKey]);

  const storyCatalysts = React.useMemo(() => {
    if (!story || story.tickers.length === 0) return [];
    const inlineEvents = extractCatalystsFromNews([story]);
    const apiEvents = catalystState.key === storyTickersKey ? catalystState.events : [];
    return mergeAndSortCatalysts([apiEvents, inlineEvents], {
      tickersFilter: story.tickers,
      limit: 5,
    });
  }, [story, catalystState, storyTickersKey]);

  // Kunci scroll latar belakang, pasang focus-trap modal, & tangkap Escape / Panah Kiri-Kanan aman
  useEffect(() => {
    if (!storyId) return;

    previousFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 60);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleCloseDrawer();
        return;
      }

      if (event.key === "Tab" && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => {
          if (el.closest("[hidden]")) return false;
          const style = window.getComputedStyle(el);
          return style.display !== "none" && style.visibility !== "hidden";
        });

        if (focusable.length > 0) {
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const active = document.activeElement;
          if (event.shiftKey) {
            if (active === first || !panelRef.current.contains(active)) {
              event.preventDefault();
              last.focus();
            }
          } else if (active === last || !panelRef.current.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }

      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      const targetEl = event.target;
      if (
        targetEl instanceof Element &&
        targetEl.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }

      if (event.key === "ArrowLeft" && storyIndex > 0) {
        event.preventDefault();
        handleNavigateStory("prev");
      } else if (event.key === "ArrowRight" && storyIndex >= 0 && storyIndex < totalStories - 1) {
        event.preventDefault();
        handleNavigateStory("next");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocusedRef.current?.isConnected) {
        previousFocusedRef.current.focus();
      }
    };
  }, [storyId, storyIndex, totalStories, handleCloseDrawer, handleNavigateStory]);

  useEffect(() => {
    return () => {
      if (pinTimerRef.current !== null) {
        window.clearTimeout(pinTimerRef.current);
        pinTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const handlePinToCanvas = () => {
    if (!story) return;
    pinNewsToCanvas(story);
    setPinnedId(story.id);
    if (pinTimerRef.current !== null) {
      window.clearTimeout(pinTimerRef.current);
    }
    pinTimerRef.current = window.setTimeout(() => {
      pinTimerRef.current = null;
      setPinnedId((prev) => (prev === story.id ? null : prev));
    }, 2000);
  };

  const handleCopyLink = async () => {
    if (!story || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(story.link);
      setCopiedId(story.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId((prev) => (prev === story.id ? null : prev));
      }, 1800);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  const isWatchlistMatch =
    Boolean(story) &&
    watchlistSet.size > 0 &&
    story!.tickers.some((t) => watchlistSet.has(t));
  const isToday = story ? isNewsFromToday(story, todayWibKey) : false;
  const sentimentVisual = story ? getSentimentVisual(story.sentiment) : null;
  const formattedTime = story
    ? formatNewsTimestamp(story.publishedAt, story.publishedWib, todayWibKey)
    : "";
  const hasPrev = storyIndex > 0;
  const hasNext = storyIndex >= 0 && storyIndex < totalStories - 1;
  const canShowImage = Boolean(story?.imageUrl && failedImageUrl !== story.imageUrl);

  const storyDispersion = useMemo(
    () => (story ? computeStoryTickerDispersion(story.tickers, quotes) : null),
    [story, quotes]
  );
  const storyTransmission = useMemo(
    () => (story ? resolveStoryTransmissionHint(story) : null),
    [story]
  );
  const readingEstimate = useMemo(
    () => (story ? estimateReadingMinutes(story.title, story.summary) : null),
    [story]
  );
  const articleAudioScript = useMemo(
    () => (story ? buildArticleAudioScript(story) : ""),
    [story]
  );
  const articleBacklinks = useMemo(
    () => (story ? findCanvasBacklinks(canvasWorkspace, { articleId: story.id }) : []),
    [canvasWorkspace, story]
  );
  const isBacklinkMenuOpen = Boolean(
    story && articleBacklinks.length > 1 && openBacklinkStoryId === story.id
  );

  useEffect(() => {
    if (!isBacklinkMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        backlinkContainerRef.current &&
        !backlinkContainerRef.current.contains(event.target as Node)
      ) {
        setOpenBacklinkStoryId(null);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [isBacklinkMenuOpen]);

  const navigateToCanvasBoard = useCallback(
    (boardId: string) => {
      setOpenBacklinkStoryId(null);
      handleCloseDrawer();
      onOpenCanvasBoard?.(boardId);
    },
    [handleCloseDrawer, onOpenCanvasBoard]
  );
  const isAudioPlaying = Boolean(story && speech.activeKey === story.id && speech.status === "playing");
  const isAudioPaused = Boolean(story && speech.activeKey === story.id && speech.status === "paused");

  const drawerContent = (
    <AnimatePresence>
      {story && sentimentVisual && (
        <div
          className="fixed inset-0 z-[70] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="news-reader-drawer-title"
        >
          {/* Backdrop buram ala NewMinds */}
          <motion.div
            key="news-reader-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={handleCloseDrawer}
            className="fixed inset-0 bg-[#1D1F23]/40 backdrop-blur-[3px]"
          />

          {/* Panel Slide-Over 540px dengan struktur 6 baris teratur */}
          <motion.aside
            ref={panelRef}
            key="news-reader-panel"
            initial={shouldReduceMotion ? { opacity: 0 } : { x: "100%", opacity: 0.96 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%", opacity: 0.96 }}
            transition={{ duration: shouldReduceMotion ? 0.15 : 0.42, ease: EASE_DRAWER }}
            className="relative z-10 w-full max-w-[540px] h-full bg-[#FBFBFA] text-[#1D1F23] border-l border-[#D5D7DC] shadow-2xl flex flex-col"
          >
            {/* Baris 1: Header Status + Tutup */}
            <div className="px-5 py-3.5 border-b border-[#E5E5DC] bg-[#F4F3EE] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#1E7B85] shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] font-semibold text-[#1D1F23] truncate">
                  Pratinjau Redaksi &bull;{" "}
                  {storyIndex >= 0
                    ? `${String(storyIndex + 1).padStart(2, "0")} / ${String(totalStories).padStart(2, "0")}`
                    : "ARTIKEL"}
                </span>
                {isToday && (
                  <span className="px-1.5 py-0.5 bg-[#1E7B85]/12 text-[#1E7B85] border border-[#1E7B85]/30 font-mono text-[10px] font-bold uppercase tracking-wider shrink-0">
                    Hari ini
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {speech.isSupported && (
                  isAudioPlaying || isAudioPaused ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 border border-[#0D7680]/45 bg-[#FBFBFA] text-[10.5px] font-medium text-[#1D1F23]">
                      <AudioEqualizerBars active={isAudioPlaying} />
                      <button
                        type="button"
                        onClick={isAudioPlaying ? speech.pause : speech.resume}
                        aria-label={isAudioPlaying ? "Jeda audio berita" : "Lanjutkan audio berita"}
                        className="inline-flex items-center gap-1 text-[#0D7680] hover:text-[#1D1F23] font-semibold transition"
                      >
                        {isAudioPlaying ? (
                          <Pause className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Play className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{isAudioPlaying ? "Jeda" : "Lanjut"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={speech.stop}
                        aria-label="Hentikan audio berita"
                        className="p-0.5 text-[#676E7E] hover:text-[#990F3D] transition"
                      >
                        <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => speech.play(articleAudioScript, story.id)}
                      aria-label="Putar audio ringkasan berita"
                      className="inline-flex items-center gap-1 px-2 py-1 border border-[#D5D7DC] bg-[#FBFBFA] hover:border-[#0D7680] hover:text-[#0D7680] text-[#4E5563] text-[10.5px] font-semibold transition"
                      title="Dengarkan ringkasan artikel (TTS id-ID)"
                    >
                      <Volume2 className="w-3 h-3" aria-hidden="true" />
                      <span className="hidden sm:inline">Audio</span>
                    </button>
                  )
                )}

                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={handleCloseDrawer}
                  aria-label="Tutup panel pratinjau berita"
                  className="w-8 h-8 inline-flex items-center justify-center border border-[#D5D7DC] bg-[#FBFBFA] hover:border-[#1D1F23] hover:bg-[#1D1F23] hover:text-white text-[#1D1F23] transition"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Baris 2: Strip Utilitas Sumber & Waktu */}
            <div className="px-5 py-2 border-b border-[#E5E5DC] bg-[#FBFBFA] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#676E7E] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-[#1D1F23] truncate">{story.publisher}</span>
                {story.sourceDomain && (
                  <>
                    <span className="text-[#C5C7CE]">/</span>
                    <span className="text-[#848B99] truncate">{story.sourceDomain}</span>
                  </>
                )}
              </div>
              <span className="tnum shrink-0">{formattedTime}</span>
            </div>

            {/* Baris 3: Aksen 2px Indikator Sentimen */}
            <div className="h-[2px] w-full bg-[#E5E5DC] shrink-0 overflow-hidden" aria-hidden="true">
              <motion.div
                key={story.id}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.45, ease: EASE_PREMIUM }}
                className={`h-full w-full origin-left ${sentimentVisual.barClass}`}
              />
            </div>

            {/* Baris 4: Konten Artikel & Kartu Intelijen 3-Sel (Scrollable) */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={story.id}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: EASE_PREMIUM }}
                  className="space-y-5"
                >
                  {/* Kategori, Backlink Canvas & Watchlist badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#676E7E]">
                      {formatNewsCategoryLabel(story.category)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {articleBacklinks.length > 0 && (
                        <div ref={backlinkContainerRef} className="relative inline-flex">
                          {articleBacklinks.length === 1 && !onOpenCanvasBoard ? (
                            <Link
                              href={`/?mode=canvas&board=${encodeURIComponent(articleBacklinks[0].boardId)}`}
                              onClick={() => {
                                setOpenBacklinkStoryId(null);
                                handleCloseDrawer();
                              }}
                              title={`Buka "${articleBacklinks[0].boardTitle}" di Canvas`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F4F3EE] hover:bg-[#EAE7DD] border border-[#1E7B85]/45 text-[#0D7680] text-[10.5px] font-mono font-semibold transition tnum"
                            >
                              <Pin className="w-2.5 h-2.5 text-[#E11D48] shrink-0" aria-hidden="true" />
                              <span>Ada di {articleBacklinks.length} Papan Canvas</span>
                              <ArrowUpRight className="w-2.5 h-2.5" aria-hidden="true" />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (articleBacklinks.length === 1) {
                                  navigateToCanvasBoard(articleBacklinks[0].boardId);
                                } else {
                                  setOpenBacklinkStoryId((prev) =>
                                    prev === story.id ? null : story.id
                                  );
                                }
                              }}
                              aria-expanded={articleBacklinks.length > 1 ? isBacklinkMenuOpen : undefined}
                              aria-haspopup={articleBacklinks.length > 1 ? "menu" : undefined}
                              title={
                                articleBacklinks.length === 1
                                  ? `Buka "${articleBacklinks[0].boardTitle}" di Canvas`
                                  : `Pilih dari ${articleBacklinks.length} papan Canvas yang menyematkan berita ini`
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F4F3EE] hover:bg-[#EAE7DD] border border-[#1E7B85]/45 text-[#0D7680] text-[10.5px] font-mono font-semibold transition tnum"
                            >
                              <Pin className="w-2.5 h-2.5 text-[#E11D48] shrink-0" aria-hidden="true" />
                              <span>Ada di {articleBacklinks.length} Papan Canvas</span>
                              {articleBacklinks.length > 1 ? (
                                <ChevronDown className="w-2.5 h-2.5" aria-hidden="true" />
                              ) : (
                                <ArrowUpRight className="w-2.5 h-2.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          {isBacklinkMenuOpen && (
                            <div
                              role="menu"
                              aria-label="Papan Canvas untuk artikel ini"
                              className="absolute right-0 top-full mt-1 z-40 w-60 border border-[#D5D7DC] bg-[#FBFBFA] shadow-xl p-1 space-y-0.5"
                            >
                              {articleBacklinks.map((match) =>
                                onOpenCanvasBoard ? (
                                  <button
                                    key={match.boardId}
                                    type="button"
                                    role="menuitem"
                                    onClick={() => navigateToCanvasBoard(match.boardId)}
                                    className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#1D1F23] hover:bg-[#F4F3EE] hover:text-[#0D7680] flex items-center justify-between gap-2 transition"
                                  >
                                    <span className="truncate font-medium">{match.boardTitle}</span>
                                    <ArrowUpRight className="w-3 h-3 shrink-0 text-[#0D7680]" aria-hidden="true" />
                                  </button>
                                ) : (
                                  <Link
                                    key={match.boardId}
                                    href={`/?mode=canvas&board=${encodeURIComponent(match.boardId)}`}
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenBacklinkStoryId(null);
                                      handleCloseDrawer();
                                    }}
                                    className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#1D1F23] hover:bg-[#F4F3EE] hover:text-[#0D7680] flex items-center justify-between gap-2 transition"
                                  >
                                    <span className="truncate font-medium">{match.boardTitle}</span>
                                    <ArrowUpRight className="w-3 h-3 shrink-0 text-[#0D7680]" aria-hidden="true" />
                                  </Link>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      )}
                      {isWatchlistMatch && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#1E7B85] text-white text-[10px] font-bold uppercase tracking-wider">
                          <Star className="w-2.5 h-2.5 fill-white" aria-hidden="true" />
                          <span>Ada di Watchlist</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Judul Serif Broadsheet */}
                  <h2
                    id="news-reader-drawer-title"
                    className="text-2xl sm:text-[27px] font-serif font-bold text-[#1D1F23] leading-[1.22]"
                    style={{ textWrap: "balance" }}
                  >
                    {story.title}
                  </h2>

                  {/* Foto Artikel */}
                  {canShowImage && story.imageUrl && (
                    <figure className="overflow-hidden border border-[#E5E5DC] bg-[#E9E8E2]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={story.imageUrl}
                        alt={story.title}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImageUrl(story.imageUrl || null)}
                        className="w-full aspect-[16/10] object-cover"
                      />
                      <figcaption className="px-3 py-1.5 bg-[#F4F3EE] border-t border-[#E5E5DC] text-[11px] text-[#676E7E] flex items-center justify-between gap-2">
                        <span>Foto redaksi: {story.publisher}</span>
                        {story.sourceDomain && (
                          <span className="font-mono text-[#848B99]">{story.sourceDomain}</span>
                        )}
                      </figcaption>
                    </figure>
                  )}

                  {/* Ringkasan */}
                  {story.summary ? (
                    <p className="text-[15px] text-[#4E5563] leading-[1.72] font-sans">
                      {story.summary}
                    </p>
                  ) : (
                    <p className="text-sm italic text-[#676E7E] leading-relaxed bg-[#F4F3EE] border border-[#E5E5DC] px-3.5 py-3">
                      Sumber RSS hanya menyediakan tajuk utama untuk berita ini. Klik &ldquo;Bedah AI&rdquo; untuk melihat transmisi dampak pasar atau buka artikel penuh pada media penerbit.
                    </p>
                  )}

                  {/* Editorial Impact Strip (FT Visual Journalism: Dispersi 1D, Transmisi Kausal, & Epistemic) */}
                  {storyDispersion && storyTransmission && readingEstimate && (
                    <div className="border border-[#D5D7DC] bg-[#F4F3EE]">
                      <div className="px-3.5 py-2 border-b border-[#E5E5DC] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.12em] text-[#676E7E]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1F23]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1E7B85]" aria-hidden="true" />
                          <span>Editorial Impact Strip</span>
                        </span>
                        <span className="px-1.5 py-0.2 border border-[#D5D7DC] bg-[#FBFBFA] text-[#4E5563]">
                          Sinyal Media RSS
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E5DC] bg-[#FBFBFA]">
                        <div className="p-3 space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#848B99]">
                            Dispersi 1D Emiten
                          </span>
                          <span
                            className={`block font-mono tnum text-xs font-bold ${
                              storyDispersion.avgChangePct === null
                                ? "text-[#4E5563]"
                                : storyDispersion.avgChangePct > 0.05
                                  ? "text-[#0D6343]"
                                  : storyDispersion.avgChangePct < -0.05
                                    ? "text-[#990F3D]"
                                    : "text-[#4E5563]"
                            }`}
                          >
                            {storyDispersion.summaryLabel}
                          </span>
                          {storyDispersion.topMover && (
                            <span className="block font-mono tnum text-[10px] text-[#676E7E]">
                              Penggerak: {storyDispersion.topMover.ticker}{" "}
                              {formatPersen(storyDispersion.topMover.changePercent, 1, true)}
                            </span>
                          )}
                        </div>

                        <div className="p-3 space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#848B99]">
                            Kanal Transmisi BEI
                          </span>
                          <span className="block text-xs font-bold text-[#1D1F23] leading-snug">
                            {storyTransmission.channelLabel}
                          </span>
                          <span className="block text-[10px] text-[#676E7E] truncate">
                            {storyTransmission.impactedSectors.join(" · ")}
                          </span>
                        </div>

                        <div className="p-3 space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#848B99]">
                            Waktu Baca &amp; Nada
                          </span>
                          <span className="block font-mono tnum text-xs font-bold text-[#1D1F23]">
                            {readingEstimate.label}
                          </span>
                          <span className={`block text-[10px] font-semibold ${sentimentVisual.textClass}`}>
                            Nada: {sentimentVisual.label} ({readingEstimate.words} kata)
                          </span>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 border-t border-[#E5E5DC] text-xs text-[#4E5563] leading-relaxed space-y-1">
                        <p>{storyTransmission.mechanismSummary}</p>
                        <p className="text-[11px] text-[#676E7E]">{sentimentVisual.note}</p>
                      </div>
                    </div>
                  )}

                  {/* Emiten Terkait -> Langsung ke Terminal */}
                  {story.tickers.length > 0 && (
                    <div className="space-y-2">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#676E7E]">
                        Buka langsung di Terminal Riset
                      </span>
                      <div className="flex flex-wrap items-center gap-2 font-mono tnum">
                        {story.tickers.map((ticker) => {
                          const isMatched = watchlistSet.has(ticker);
                          const quote = quotes?.[ticker];
                          const hasQuote = Boolean(
                            quote && Number.isFinite(quote.changePercent) && quote.price > 0
                          );
                          const pct = hasQuote ? quote!.changePercent : 0;
                          const pctClass = isMatched
                            ? pct > 0
                              ? "text-[#A7F3D0]"
                              : pct < 0
                                ? "text-[#FECDD3]"
                                : "text-white/80"
                            : pct > 0
                              ? "text-[#0D6343] group-hover/rchip:text-white"
                              : pct < 0
                                ? "text-[#990F3D] group-hover/rchip:text-white"
                                : "text-[#676E7E] group-hover/rchip:text-white";
                          return (
                            <button
                              key={ticker}
                              type="button"
                              onClick={() => {
                                handleCloseDrawer();
                                onSelectStockFromNews(ticker, "", story.title, story);
                              }}
                              title={
                                hasQuote
                                  ? `${ticker} · ${formatRupiah(quote!.price)} (${formatPersen(pct, 1, true)}) • Buka di Terminal`
                                  : `Buka ${ticker} di Terminal`
                              }
                              className={`group/rchip inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-semibold transition ${
                                isMatched
                                  ? "bg-[#1E7B85] text-white border-[#1E7B85] hover:bg-[#166068]"
                                  : "bg-[#F4F3EE] hover:bg-[#1E7B85] text-[#1D1F23] hover:text-white border-[#D5D7DC] hover:border-[#1E7B85]"
                              }`}
                            >
                              <span>{ticker}</span>
                              {hasQuote && (
                                <span className={`text-[11px] font-medium tabular-nums ${pctClass}`}>
                                  {formatPersen(pct, 1, true)}
                                </span>
                              )}
                              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>

                      {/* Agenda & Katalis Emiten Terkait (FT Broadsheet Hairline Strip) */}
                      <div className="mt-3 pt-3 border-t border-[#E5E5DC] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#4E5563]">
                            <Calendar className="w-3 h-3 text-[#0D7680]" aria-hidden="true" />
                            <span>Agenda &amp; Katalis Emiten</span>
                          </span>
                          <span className="font-mono text-[9.5px] text-[#676E7E]">
                            Kalender &amp; Aksi Korporasi
                          </span>
                        </div>

                        {isCatalystsLoading && storyCatalysts.length === 0 ? (
                          <div className="space-y-1.5">
                            <div className="h-9 bg-[#EFECE3] animate-pulse" />
                            <div className="h-9 bg-[#EFECE3] animate-pulse" />
                          </div>
                        ) : storyCatalysts.length === 0 ? (
                          <p className="text-[11px] text-[#676E7E] leading-relaxed">
                            Belum ada jadwal dividen, RUPS, atau rilis laba terdekat yang tercatat untuk emiten terkait.
                          </p>
                        ) : (
                          <div className="divide-y divide-[#E5E5DC] border border-[#E5E5DC] bg-[#F4F3EE]">
                            {storyCatalysts.map((ev) => {
                              const kindMeta = getCatalystKindMeta(ev.kind);
                              const tierLabel =
                                ev.epistemic.tier === "verified_live"
                                  ? "Terverifikasi"
                                  : ev.epistemic.tier === "scheduled_catalyst"
                                  ? "Estimasi"
                                  : ev.epistemic.tier === "media_claim"
                                  ? "Sinyal Berita"
                                  : "Acuan";
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={() => {
                                    handleCloseDrawer();
                                    onSelectStockFromNews(ev.ticker, "", story.title, story);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#EAE8DF] transition flex items-start justify-between gap-2.5"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono text-[10px] font-bold text-[#1D1F23]">
                                        {ev.ticker}
                                      </span>
                                      <span className="text-[10px] font-medium text-[#0D7680]">
                                        {kindMeta.shortLabel}
                                      </span>
                                      <span className="font-mono text-[9px] px-1 py-0.2 border border-[#D5D7DC] text-[#4E5563] bg-[#FBFBFA]">
                                        {tierLabel}
                                      </span>
                                    </div>
                                    <p className="text-[11.5px] text-[#1D1F23] font-medium leading-snug line-clamp-1">
                                      {ev.title}
                                    </p>
                                    <span className="block text-[10px] text-[#676E7E] truncate">
                                      {ev.epistemic.sourceLabel}
                                    </span>
                                  </div>
                                  <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-[#1D1F23] bg-[#FBFBFA] border border-[#D5D7DC] px-1.5 py-0.5">
                                    {ev.dateLabel}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Baris 5: Bar Aksi Utama */}
            <div className="px-5 py-3.5 border-t border-[#E5E5DC] bg-[#F4F3EE] flex flex-wrap items-center gap-2.5 shrink-0">
              {onAskAiLiveNews && (
                <MagneticButton
                  onClick={() => {
                    handleCloseDrawer();
                    onAskAiLiveNews(story);
                  }}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#1E7B85] hover:bg-[#166068] text-white text-xs font-semibold tracking-wide transition"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bedah Dampak AI</span>
                </MagneticButton>
              )}

              <a
                href={story.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#FBFBFA] hover:bg-[#1D1F23] text-[#1D1F23] hover:text-white border border-[#1D1F23] text-xs font-semibold tracking-wide transition"
              >
                <span>Baca Artikel Asli</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>

              {onToggleBookmark && (
                <button
                  type="button"
                  onClick={() => onToggleBookmark(story)}
                  aria-pressed={isBookmarked}
                  title={isBookmarked ? "Hapus dari berita tersimpan" : "Simpan berita ini"}
                  aria-label={isBookmarked ? "Hapus dari berita tersimpan" : "Simpan berita ini"}
                  className={`h-[38px] px-3 inline-flex items-center justify-center gap-1.5 border text-xs font-medium transition ${
                    isBookmarked
                      ? "bg-[#1E7B85]/12 border-[#1E7B85] text-[#1E7B85]"
                      : "bg-[#FBFBFA] hover:bg-[#E5E5DC] text-[#676E7E] hover:text-[#1D1F23] border-[#D5D7DC]"
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${isBookmarked ? "fill-[#1E7B85]" : ""}`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">{isBookmarked ? "Tersimpan" : "Simpan"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePinToCanvas}
                title="Sematkan berita ini ke papan investigasi Canvas"
                aria-label="Pin ke Canvas"
                className={`h-[38px] px-3 inline-flex items-center justify-center gap-1.5 border text-xs font-medium transition ${
                  pinnedId === story.id
                    ? "bg-[#2EB886]/15 border-[#2EB886] text-[#0D6343]"
                    : "bg-[#FBFBFA] hover:bg-[#E5E5DC] text-[#676E7E] hover:text-[#1D1F23] border-[#D5D7DC]"
                }`}
              >
                {pinnedId === story.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D6343]" aria-hidden="true" />
                    <span className="hidden sm:inline">Di Canvas</span>
                  </>
                ) : (
                  <>
                    <Pin className="w-3.5 h-3.5 text-[#E11D48]" aria-hidden="true" />
                    <span className="hidden sm:inline">Pin Canvas</span>
                  </>
                )}
              </button>

              {onBuildThesisBoard && (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseDrawer();
                    onBuildThesisBoard(story);
                  }}
                  title="Buat papan investigasi Canvas lengkap (berita + makro + saham terdampak + 3 catatan tesis)"
                  className="h-[38px] px-3 inline-flex items-center justify-center gap-1.5 border border-[#1E7B85] bg-[#1E7B85]/10 hover:bg-[#1E7B85] text-[#0D7680] hover:text-white text-xs font-semibold transition"
                >
                  <Network className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bangun Papan Tesis</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyLink}
                title="Salin tautan berita"
                aria-label="Salin tautan berita"
                className="h-[38px] px-3 inline-flex items-center justify-center gap-1 bg-[#FBFBFA] hover:bg-[#E5E5DC] text-[#676E7E] hover:text-[#1D1F23] border border-[#D5D7DC] text-xs font-medium transition"
              >
                {copiedId === story.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D6343]" aria-hidden="true" />
                    <span className="text-[#0D6343]">Disalin</span>
                  </>
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Baris 6: Footer Navigasi Antar Berita */}
            <div className="px-5 py-2.5 border-t border-[#E5E5DC] bg-[#FBFBFA] flex items-center justify-between text-[11px] shrink-0">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => handleNavigateStory("prev")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D5D7DC] text-[#1D1F23] hover:border-[#1E7B85] hover:text-[#1E7B85] disabled:opacity-35 disabled:pointer-events-none font-medium transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sebelumnya</span>
              </button>

              <span className="font-mono text-[10px] text-[#848B99] hidden sm:inline">
                Gunakan tombol &larr; / &rarr; atau Esc
              </span>

              <button
                type="button"
                disabled={!hasNext}
                onClick={() => handleNavigateStory("next")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D5D7DC] text-[#1D1F23] hover:border-[#1E7B85] hover:text-[#1E7B85] disabled:opacity-35 disabled:pointer-events-none font-medium transition"
              >
                <span>Berikutnya</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );

  if (!isClient) return null;
  return createPortal(drawerContent, document.body);
};
