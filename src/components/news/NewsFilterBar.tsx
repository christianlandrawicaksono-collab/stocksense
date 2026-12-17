"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Film,
  RotateCcw,
  Star,
  X,
} from "lucide-react";
import type { LiveMarketNewsItem, MacroCategory, SentimentType } from "@/types/market";
import type { MarketProvider } from "@/lib/market-data";
import type { NewsPublisherGroup, NewsTimeRange } from "@/lib/news-brief";
import {
  EASE_PREMIUM,
  FILTER_CHIP_VARIANTS,
  POPOVER_PANEL_VARIANTS,
  POPOVER_REDUCED_VARIANTS,
  SPRING_INDICATOR,
} from "./newsMotion";

export type NewsFilterCategory = "ALL" | MacroCategory | "CORPORATE";
export type NewsFilterSentiment = "ALL" | SentimentType;

const PUBLISHER_PILLS: readonly {
  id: NewsPublisherGroup;
  label: string;
  triggerLabel: string;
}[] = [
  { id: "ALL", label: "Semua media", triggerLabel: "Semua" },
  { id: "CNBC", label: "CNBC", triggerLabel: "CNBC" },
  { id: "ANTARA", label: "ANTARA", triggerLabel: "ANTARA" },
  { id: "CNN", label: "CNN", triggerLabel: "CNN" },
  { id: "KONTAN", label: "Kontan", triggerLabel: "Kontan" },
  { id: "OTHER", label: "Lainnya", triggerLabel: "Lainnya" },
];

const CATEGORY_TABS: readonly { id: NewsFilterCategory; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "CORPORATE", label: "Korporasi & bursa" },
  { id: "MONETARY_CURRENCY", label: "Moneter dan FX" },
  { id: "GLOBAL_MACRO", label: "Makro global" },
  { id: "DOMESTIC_POLITICS", label: "Politik dan fiskal" },
  { id: "COMMODITIES", label: "Komoditas & energi" },
];

const SENTIMENT_OPTIONS: readonly {
  id: NewsFilterSentiment;
  label: string;
  description: string;
  dotClass: string;
}[] = [
  {
    id: "ALL",
    label: "Semua",
    description: "Seluruh nada pemberitaan",
    dotClass: "bg-[#848B99]",
  },
  {
    id: "BULLISH",
    label: "Positif",
    description: "Katalis positif & penguatan",
    dotClass: "bg-[#0D6343]",
  },
  {
    id: "BEARISH",
    label: "Negatif",
    description: "Risiko, koreksi & tekanan",
    dotClass: "bg-[#990F3D]",
  },
];

type OpenMenuKey = "publisher" | "sentiment" | null;

interface FilterPopoverOption<T extends string> {
  id: T;
  label: string;
  description?: string;
  dotClass?: string;
  count?: number;
  barRatio?: number;
}

interface FilterPopoverMenuProps<T extends string> {
  labelPrefix: string;
  activeLabel: string;
  activeDotClass?: string;
  menuTitle: string;
  menuAriaLabel: string;
  clearAriaLabel: string;
  layoutHoverId: string;
  isOpen: boolean;
  isFiltered: boolean;
  value: T;
  options: readonly FilterPopoverOption<T>[];
  shouldReduceMotion: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (value: T) => void;
  onClear: () => void;
}

function FilterPopoverMenu<T extends string>({
  labelPrefix,
  activeLabel,
  activeDotClass,
  menuTitle,
  menuAriaLabel,
  clearAriaLabel,
  layoutHoverId,
  isOpen,
  isFiltered,
  value,
  options,
  shouldReduceMotion,
  onOpenChange,
  onSelect,
  onClear,
}: FilterPopoverMenuProps<T>) {
  const [hoveredId, setHoveredId] = useState<T | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      setHoveredId(null);
      onOpenChange(false);
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    },
    [onOpenChange]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeMenu]);

  const handleToggleTrigger = () => {
    if (isOpen) {
      closeMenu(false);
    } else {
      setHoveredId(value);
      onOpenChange(true);
    }
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();

    const selectedIdx = Math.max(
      0,
      options.findIndex((opt) => opt.id === value)
    );
    const targetIdx = event.key === "ArrowUp" ? options.length - 1 : selectedIdx;

    if (!isOpen) {
      setHoveredId(options[targetIdx]?.id ?? value);
      onOpenChange(true);
      window.requestAnimationFrame(() => {
        optionRefs.current[targetIdx]?.focus();
      });
      return;
    }

    optionRefs.current[targetIdx]?.focus();
  };

  const handleListboxKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      closeMenu(false);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }

    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }

    event.preventDefault();
    if (options.length === 0) return;

    const currentIdx = optionRefs.current.findIndex(
      (node) => node === document.activeElement
    );
    let nextIdx = 0;

    if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = options.length - 1;
    } else if (event.key === "ArrowDown") {
      nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % options.length;
    } else {
      nextIdx =
        currentIdx < 0
          ? options.length - 1
          : (currentIdx - 1 + options.length) % options.length;
    }

    optionRefs.current[nextIdx]?.focus();
  };

  return (
    <div ref={containerRef} className="static sm:relative inline-flex items-center">
      <div
        className={`inline-flex items-stretch border transition-colors ${
          isFiltered
            ? "bg-[#1E7B85]/[0.08] border-[#1E7B85]/55 text-[#0D7680]"
            : isOpen
              ? "bg-[#F4F3EE] border-[#1D1F23]/40 text-[#1D1F23]"
              : "bg-[#FBFBFA] border-[#D5D7DC] text-[#4E5563] hover:border-[#1E7B85]/60 hover:text-[#1D1F23]"
        }`}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          onClick={handleToggleTrigger}
          onKeyDown={handleTriggerKeyDown}
          className="h-[30px] inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap"
        >
          <span
            className={
              isFiltered
                ? "text-[#0D7680]/80 font-normal"
                : "text-[#676E7E] font-normal"
            }
          >
            {labelPrefix}:{" "}
          </span>
          {activeDotClass && (
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeDotClass}`}
            />
          )}
          <span
            className={
              isFiltered ? "font-semibold text-[#0D7680]" : "font-semibold text-[#1D1F23]"
            }
          >
            {activeLabel}
          </span>
          <ChevronDown
            className={`w-3 h-3 transition-transform duration-150 ${
              isOpen ? "rotate-180" : ""
            } ${isFiltered ? "text-[#0D7680]" : "text-[#676E7E]"}`}
            aria-hidden="true"
          />
        </button>

        {isFiltered && (
          <button
            type="button"
            onClick={() => {
              if (isOpen) closeMenu(false);
              onClear();
            }}
            aria-label={clearAriaLabel}
            title={clearAriaLabel}
            className="h-[30px] w-[26px] inline-flex items-center justify-center border-l border-[#1E7B85]/25 text-[#0D7680] hover:bg-[#1E7B85] hover:text-white transition-colors"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id={listboxId}
            role="listbox"
            aria-label={menuAriaLabel}
            variants={shouldReduceMotion ? POPOVER_REDUCED_VARIANTS : POPOVER_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onKeyDown={handleListboxKeyDown}
            onMouseLeave={() => setHoveredId(null)}
            className="absolute left-0 right-0 sm:left-0 sm:right-auto top-full mt-1.5 z-30 sm:w-[264px] origin-top sm:origin-top-left bg-[#FCFBF7] border border-[#D5D7DC] shadow-[0_12px_28px_-8px_rgba(29,31,35,0.16)] p-1.5"
          >
            <div className="px-2 py-1 mb-1 border-b border-[#EAE7DD] flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.11em] text-[#676E7E] font-semibold">
                {menuTitle}
              </span>
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    closeMenu(true);
                  }}
                  className="text-[10px] font-medium text-[#0D7680] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-0.5">
              {options.map((opt, idx) => {
                const isSelected = value === opt.id;
                const isHighlighted = hoveredId === opt.id;
                return (
                  <button
                    key={opt.id}
                    ref={(node) => {
                      optionRefs.current[idx] = node;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHoveredId(opt.id)}
                    onFocus={() => setHoveredId(opt.id)}
                    onClick={() => {
                      onSelect(opt.id);
                      closeMenu(true);
                    }}
                    className={`relative w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] transition-colors z-10 ${
                      isSelected
                        ? "text-[#0D7680] font-semibold"
                        : "text-[#1D1F23] font-medium"
                    }`}
                  >
                    {isHighlighted && !shouldReduceMotion && (
                      <motion.span
                        layoutId={layoutHoverId}
                        transition={SPRING_INDICATOR}
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#F4F3EE] -z-10"
                      />
                    )}
                    {isHighlighted && shouldReduceMotion && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#F4F3EE] -z-10"
                      />
                    )}

                    <div className="min-w-0 flex items-center gap-2">
                      {opt.dotClass && (
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="truncate leading-tight">{opt.label}</div>
                        {opt.description && (
                          <div className="text-[10px] font-normal text-[#676E7E] leading-tight mt-0.5 truncate">
                            {opt.description}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {typeof opt.barRatio === "number" && (
                        <span
                          aria-hidden="true"
                          className="w-10 h-1 bg-[#E5E2D9] overflow-hidden inline-flex"
                        >
                          <span
                            style={{ transform: `scaleX(${opt.barRatio})` }}
                            className={`h-full w-full origin-left transition-transform duration-200 ${
                              isSelected ? "bg-[#1E7B85]" : "bg-[#1E7B85]/60"
                            }`}
                          />
                        </span>
                      )}
                      {typeof opt.count === "number" && (
                        <span className="font-mono text-[10px] text-[#5A6068] tnum min-w-[18px] text-right">
                          {opt.count}
                        </span>
                      )}
                      <Check
                        className={`w-3.5 h-3.5 text-[#0D7680] transition-opacity ${
                          isSelected ? "opacity-100" : "opacity-0"
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface NewsFilterBarProps {
  provider: MarketProvider;
  totalLiveNewsCount: number;
  todayNewsCount: number;
  categoryCounts: Record<string, number>;
  publisherCounts: Record<NewsPublisherGroup, number>;
  selectedCategory: NewsFilterCategory;
  onSelectCategory: (cat: NewsFilterCategory) => void;
  selectedTimeRange: NewsTimeRange;
  onSelectTimeRange: (range: NewsTimeRange) => void;
  watchlistSize: number;
  liveWatchlistCount: number;
  onlyWatchlist: boolean;
  onToggleWatchlist: () => void;
  onOpenTerminalWatchlist?: () => void;
  selectedSentiment: NewsFilterSentiment;
  onSelectSentiment: (sentiment: NewsFilterSentiment) => void;
  selectedPublisherGroup: NewsPublisherGroup;
  onSelectPublisherGroup: (group: NewsPublisherGroup) => void;
  onlyVideoView: boolean;
  onToggleVideoView: () => void;
  onlyBookmarked: boolean;
  bookmarkedCount: number;
  onToggleBookmarkedView: () => void;
  selectedTickerFilter: string | null;
  filteredLiveNewsCount: number;
  activeBriefHeadline: string;
  onClearTickerFilter: () => void;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
}

export const NewsFilterBar: React.FC<NewsFilterBarProps> = ({
  provider,
  totalLiveNewsCount,
  todayNewsCount,
  categoryCounts,
  publisherCounts,
  selectedCategory,
  onSelectCategory,
  selectedTimeRange,
  onSelectTimeRange,
  watchlistSize,
  liveWatchlistCount,
  onlyWatchlist,
  onToggleWatchlist,
  onOpenTerminalWatchlist,
  selectedSentiment,
  onSelectSentiment,
  selectedPublisherGroup,
  onSelectPublisherGroup,
  onlyVideoView,
  onToggleVideoView,
  onlyBookmarked,
  bookmarkedCount,
  onToggleBookmarkedView,
  selectedTickerFilter,
  filteredLiveNewsCount,
  activeBriefHeadline,
  onClearTickerFilter,
  onSelectStockFromNews,
  hasActiveFilters = false,
  onResetFilters,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [openMenu, setOpenMenu] = useState<OpenMenuKey>(null);

  const showMediaAndCollectionControls =
    provider === "yahoo" && (totalLiveNewsCount > 0 || bookmarkedCount > 0);

  const visiblePublishers = useMemo(
    () =>
      PUBLISHER_PILLS.filter(
        (pill) =>
          pill.id === "ALL" ||
          (publisherCounts[pill.id] ?? 0) > 0 ||
          selectedPublisherGroup === pill.id
      ),
    [publisherCounts, selectedPublisherGroup]
  );

  const maxPublisherCount = useMemo(() => {
    let max = 1;
    for (const pill of visiblePublishers) {
      if (pill.id === "ALL") continue;
      const count = publisherCounts[pill.id] ?? 0;
      if (count > max) max = count;
    }
    return max;
  }, [visiblePublishers, publisherCounts]);

  const publisherOptions = useMemo<FilterPopoverOption<NewsPublisherGroup>[]>(
    () =>
      visiblePublishers.map((pill) => {
        const count = publisherCounts[pill.id] ?? 0;
        return {
          id: pill.id,
          label: pill.label,
          count: totalLiveNewsCount > 0 || count > 0 ? count : undefined,
          barRatio:
            pill.id !== "ALL" && totalLiveNewsCount > 0
              ? Math.max(0.06, Math.min(1, count / maxPublisherCount))
              : undefined,
        };
      }),
    [visiblePublishers, publisherCounts, totalLiveNewsCount, maxPublisherCount]
  );

  const activePublisherMeta =
    PUBLISHER_PILLS.find((p) => p.id === selectedPublisherGroup) ?? PUBLISHER_PILLS[0];
  const activeSentimentMeta =
    SENTIMENT_OPTIONS.find((s) => s.id === selectedSentiment) ?? SENTIMENT_OPTIONS[0];

  const timeOptions = useMemo(
    () => [
      {
        id: "ALL" as NewsTimeRange,
        label: "3 Hari",
        title: `Tampilkan seluruh berita maksimal 3 hari terakhir (${totalLiveNewsCount} berita)`,
      },
      {
        id: "TODAY" as NewsTimeRange,
        label: "Hari ini",
        title: `Saring hanya berita baru yang terbit hari ini WIB (${todayNewsCount} berita)`,
      },
    ],
    [totalLiveNewsCount, todayNewsCount]
  );

  return (
    <div className="space-y-2.5">
      {/* Baris 1: Tab Kategori Broadsheet (tanpa angka count) + Pemisah + Destinasi (Video & Tersimpan) */}
      <div className="flex items-center justify-between gap-3 border-b border-[#D5D7DC] text-xs">
        <div
          role="tablist"
          aria-label="Kategori berita pasar"
          className="min-w-0 flex-1 flex items-center gap-x-4 lg:gap-x-5 overflow-x-auto scrollbar-none news-tabs-fade pr-4"
        >
          {CATEGORY_TABS.map((cat) => {
            const count = categoryCounts[cat.id] ?? 0;
            const isSelected = selectedCategory === cat.id;
            const isEmpty = totalLiveNewsCount > 0 && count === 0 && !isSelected;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectCategory(cat.id)}
                title={
                  totalLiveNewsCount > 0 ? `${cat.label} (${count} berita)` : cat.label
                }
                className={`relative min-h-[38px] inline-flex items-center px-0.5 transition-colors whitespace-nowrap -mb-px ${
                  isSelected
                    ? "text-[#1D1F23] font-bold"
                    : isEmpty
                      ? "text-[#848B99] hover:text-[#4E5563] font-medium"
                      : "text-[#4E5563] hover:text-[#1D1F23] font-medium"
                }`}
              >
                <span>{cat.label}</span>
                {isSelected && (
                  <motion.span
                    layoutId="news-category-underline"
                    transition={SPRING_INDICATOR}
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E7B85]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {showMediaAndCollectionControls && (
          <div className="flex items-center gap-1.5 shrink-0 pb-1 text-[11px]">
            <span
              aria-hidden="true"
              className="hidden sm:block h-4 w-px bg-[#D5D7DC] mr-1"
            />
            <button
              type="button"
              aria-pressed={onlyVideoView}
              onClick={onToggleVideoView}
              className={`h-[30px] inline-flex items-center gap-1.5 px-2.5 border font-medium transition ${
                onlyVideoView
                  ? "bg-[#1E7B85] text-white border-[#1E7B85] font-semibold"
                  : "bg-transparent hover:bg-[#F4F3EE] text-[#4E5563] hover:text-[#1D1F23] border-transparent hover:border-[#D5D7DC]"
              }`}
              title="Tampilkan koleksi berita video & siaran TV pasar secara terpisah"
            >
              <Film
                className={`w-3 h-3 ${onlyVideoView ? "text-white" : "text-[#0D7680]"}`}
                aria-hidden="true"
              />
              <span>Video</span>
            </button>

            <button
              type="button"
              aria-pressed={onlyBookmarked}
              onClick={onToggleBookmarkedView}
              aria-label={`Tersimpan (${bookmarkedCount})`}
              className={`h-[30px] inline-flex items-center gap-1.5 px-2.5 border font-medium transition ${
                onlyBookmarked
                  ? "bg-[#1E7B85] text-white border-[#1E7B85] font-semibold"
                  : "bg-transparent hover:bg-[#F4F3EE] text-[#4E5563] hover:text-[#1D1F23] border-transparent hover:border-[#D5D7DC]"
              }`}
              title="Tampilkan daftar berita yang Anda simpan di perangkat ini"
            >
              <Bookmark
                className={`w-3 h-3 ${
                  onlyBookmarked
                    ? "fill-white text-white"
                    : bookmarkedCount > 0
                      ? "text-[#0D7680] fill-[#1E7B85]/20"
                      : "text-[#676E7E]"
                }`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Tersimpan</span>
              {bookmarkedCount > 0 && (
                <span
                  className={`font-mono text-[10px] tnum px-1 py-[1px] leading-none ${
                    onlyBookmarked
                      ? "bg-white/20 text-white"
                      : "bg-[#1E7B85]/12 text-[#0D7680] font-semibold"
                  }`}
                >
                  {bookmarkedCount}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Baris 2: Toolbar Filter Ringkas — overflow-visible agar popover bebas clipping */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 text-[11px] overflow-visible">
        <div className="flex flex-wrap items-center gap-2 overflow-visible">
          {/* Switch Rentang Waktu: 3 Hari vs Hari ini (tanpa angka duplikat & tanpa blok hitam solid) */}
          <div
            role="group"
            aria-label="Rentang waktu berita"
            className="inline-flex items-center bg-[#F4F3EE] border border-[#E2DFD7] p-0.5"
          >
            {timeOptions.map((opt) => {
              const isActive = selectedTimeRange === opt.id;
              const isTodayActive = isActive && opt.id === "TODAY";
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  aria-pressed={isActive}
                  onClick={() => onSelectTimeRange(opt.id)}
                  className={`relative h-[26px] px-2.5 inline-flex items-center gap-1.5 transition-colors z-10 whitespace-nowrap ${
                    isTodayActive
                      ? "text-white font-semibold"
                      : isActive
                        ? "text-[#1D1F23] font-semibold"
                        : "text-[#5A6068] hover:text-[#1D1F23] font-medium"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="news-time-pill"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className={`absolute inset-0 -z-10 ${
                        isTodayActive
                          ? "bg-[#1E7B85]"
                          : "bg-[#FCFBF7] border border-[#D5D7DC] shadow-[0_1px_2px_rgba(29,31,35,0.06)]"
                      }`}
                    />
                  )}
                  {opt.id === "TODAY" && todayNewsCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isTodayActive ? "bg-[#5EEAD4]" : "bg-[#2EB886]"
                      }`}
                    />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {showMediaAndCollectionControls && (
            <FilterPopoverMenu
              labelPrefix="Media"
              activeLabel={activePublisherMeta.triggerLabel}
              menuTitle="Sumber Media"
              menuAriaLabel="Filter sumber media"
              clearAriaLabel="Hapus filter media"
              layoutHoverId="news-media-option-hover"
              isOpen={openMenu === "publisher"}
              isFiltered={selectedPublisherGroup !== "ALL"}
              value={selectedPublisherGroup}
              options={publisherOptions}
              shouldReduceMotion={shouldReduceMotion}
              onOpenChange={(open) => setOpenMenu(open ? "publisher" : null)}
              onSelect={onSelectPublisherGroup}
              onClear={() => onSelectPublisherGroup("ALL")}
            />
          )}

          <FilterPopoverMenu
            labelPrefix="Sentimen"
            activeLabel={activeSentimentMeta.label}
            activeDotClass={
              selectedSentiment !== "ALL" ? activeSentimentMeta.dotClass : undefined
            }
            menuTitle="Sentimen Berita"
            menuAriaLabel="Filter sentimen berita"
            clearAriaLabel="Hapus filter sentimen"
            layoutHoverId="news-sentiment-option-hover"
            isOpen={openMenu === "sentiment"}
            isFiltered={selectedSentiment !== "ALL"}
            value={selectedSentiment}
            options={SENTIMENT_OPTIONS}
            shouldReduceMotion={shouldReduceMotion}
            onOpenChange={(open) => setOpenMenu(open ? "sentiment" : null)}
            onSelect={onSelectSentiment}
            onClear={() => onSelectSentiment("ALL")}
          />

          {watchlistSize > 0 ? (
            <button
              type="button"
              aria-pressed={onlyWatchlist}
              aria-label={`Berita Watchlist (${liveWatchlistCount})`}
              onClick={onToggleWatchlist}
              className={`h-[30px] inline-flex items-center gap-1.5 px-2.5 border text-[11px] transition active:scale-[0.98] whitespace-nowrap ${
                onlyWatchlist
                  ? "bg-[#1E7B85] text-white border-[#1E7B85] font-semibold"
                  : liveWatchlistCount > 0
                    ? "bg-[#F4F3EE] text-[#1D1F23] hover:border-[#1E7B85] border-[#D5D7DC] font-semibold"
                    : "bg-transparent text-[#676E7E] hover:text-[#1D1F23] border-[#E2DFD7] hover:border-[#1E7B85]/60 font-medium"
              }`}
              title="Saring hanya berita yang menyebut saham Watchlist Anda"
            >
              <Bookmark
                className={`w-3 h-3 ${
                  onlyWatchlist
                    ? "fill-white text-white"
                    : liveWatchlistCount > 0
                      ? "text-[#0D7680]"
                      : "text-[#848B99]"
                }`}
                aria-hidden="true"
              />
              <span>Watchlist</span>
              {liveWatchlistCount > 0 && (
                <span
                  className={`font-mono text-[10px] tnum px-1 py-[1px] leading-none ${
                    onlyWatchlist
                      ? "bg-white/20 text-white"
                      : "bg-[#1E7B85]/12 text-[#0D7680] font-semibold"
                  }`}
                >
                  {liveWatchlistCount}
                </span>
              )}
            </button>
          ) : (
            onOpenTerminalWatchlist && (
              <button
                type="button"
                onClick={onOpenTerminalWatchlist}
                className="h-[30px] inline-flex items-center gap-1.5 px-2.5 border border-[#E2DFD7] bg-transparent hover:bg-[#F4F3EE] hover:border-[#1E7B85]/60 text-[#5A6068] hover:text-[#0D7680] text-[11px] font-medium transition whitespace-nowrap"
                title="Pilih saham favorit di Watchlist Terminal agar beritanya diprioritaskan di sini"
              >
                <Star className="w-3 h-3 text-[#0D7680]" aria-hidden="true" />
                <span>Atur Watchlist</span>
              </button>
            )
          )}
        </div>

        {/* Ringkasan jumlah hasil tunggal + Reset kondisional */}
        <div className="flex items-center gap-2.5 shrink-0 ml-auto">
          {onlyVideoView ? (
            <span className="font-mono text-[11px] text-[#5A6068]">Mode arsip video</span>
          ) : (
            (totalLiveNewsCount > 0 || bookmarkedCount > 0) && (
              <span className="font-mono text-[11px] text-[#5A6068] tnum">
                Menampilkan{" "}
                <strong className="text-[#1D1F23] font-semibold">
                  {filteredLiveNewsCount}
                </strong>{" "}
                berita
              </span>
            )
          )}

          <AnimatePresence mode="popLayout">
            {hasActiveFilters && onResetFilters && (
              <motion.button
                key="news-reset-all"
                type="button"
                variants={shouldReduceMotion ? POPOVER_REDUCED_VARIANTS : FILTER_CHIP_VARIANTS}
                initial="hidden"
                animate="visible"
                exit="exit"
                onClick={() => {
                  setOpenMenu(null);
                  onResetFilters();
                }}
                aria-label="Reset semua"
                title="Kembalikan seluruh filter ke bawaan"
                className="h-[26px] inline-flex items-center gap-1 px-2 text-[11px] font-medium text-[#5A6068] hover:text-[#1D1F23] hover:bg-[#F4F3EE] border border-transparent hover:border-[#D5D7DC] transition-colors"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Active Ticker Filter Banner from "Disorot" */}
      <AnimatePresence>
        {selectedTickerFilter && (
          <motion.div
            key="active-ticker-banner"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_PREMIUM }}
            className="bg-[#1E7B85]/[0.06] border border-[#1E7B85]/35 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#5A6068]">Menyaring berita emiten:</span>
              <button
                type="button"
                onClick={onClearTickerFilter}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#1E7B85] hover:bg-[#166068] text-white font-mono font-semibold text-[11px] transition"
                title={`Hapus filter ${selectedTickerFilter}`}
              >
                <span>{selectedTickerFilter}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
              <span className="text-[11px] text-[#5A6068]">
                ({filteredLiveNewsCount} berita)
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onSelectStockFromNews(selectedTickerFilter, "", activeBriefHeadline)
                }
                className="inline-flex items-center space-x-1 font-semibold text-[#0D7680] hover:underline"
              >
                <span>Buka {selectedTickerFilter} di Terminal</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClearTickerFilter}
                className="text-[#5A6068] hover:text-[#1D1F23] hover:underline"
              >
                Tampilkan semua
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
